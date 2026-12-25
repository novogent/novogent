import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { botCard } from "@novogent/db/schema/cards";
import { putOff } from "@novogent/db/schema/put-off";
import { kanban } from "@novogent/hermes";
import { and, desc, eq, gt, inArray, isNull, like, lte } from "drizzle-orm";
import { z } from "zod";

import { notifierFor } from "../push/notifier";
import {
  CARD_REPLIES_MAX,
  CARD_SOURCES_MAX,
  CARD_WHY_MAX,
  cardKindSchema,
  cardReplySchema,
  cardSourceSchema,
  type BotCard,
  type CardKind,
  type CardList,
  type CardReason,
  type RateCardInput,
} from "../schemas/cards";
import { returnsAt } from "../schemas/put-off";
import { BindingError } from "./bindings";
import { CardGone, CardRefused } from "./board";
import { boardValue, onBoard, withCompanyCard, workerCardId } from "./company-board";
import { CompanyDesk, ToolRefusal } from "./desk";
import { writePromptFile } from "./files";
import { verifyTargets } from "./identity";
import { companyDirectory, type CompanySource } from "./installations";
import { dropOldPutOffs, RAISED, requirePutOffTime } from "./put-off";

// Cards Bots raise for the company's people (`raise_card`): the morning brief, follow-ups and
// deadlines. People rate, postpone or finish them; each Bot reads its ratings back in its prompt
// (`card-ratings.json`, one rendered section per Bot), so it raises more of what helped.

const newId = () => randomBytes(12).toString("base64url");
const DAY_MS = 86_400_000;
/** A Bot may hold a follow-up back this long at most. */
const SHOW_LATER_MAX_MS = 366 * DAY_MS;
/** Timers longer than this overflow; a longer wait is timed again when it ends. */
const MAX_TIMER_MS = 2 ** 31 - 1;
/** The ratings a Bot reads back: its newest, over this long. */
const RATINGS_SHOWN = 20;
const RATINGS_SINCE_MS = 60 * DAY_MS;
/**
 * An open card closes by itself once it no longer helps: a brief a week after it showed, a deadline
 * a week after it fell due, a follow-up nobody came back to in 90 days. Nobody is its `done_by`.
 */
const CLOSES_AFTER_MS: Record<CardKind, number> = {
  brief: 7 * DAY_MS,
  deadline: 7 * DAY_MS,
  follow_up: 90 * DAY_MS,
};
/**
 * A Bot whose newest follow-ups, this many of them and going back this far, all went unanswered
 * raises one a week until somebody answers one.
 */
const UNANSWERED_CARDS = 3;
const UNANSWERED_MS = 14 * DAY_MS;
const QUIETER_EVERY_MS = 7 * DAY_MS;
/** A deadline first told earlier than this before it falls due is told once more at this point. */
const DUE_NOTICE_MS = DAY_MS;

export const raiseCardArgs = z
  .object({
    kind: cardKindSchema,
    title: z.string().trim().min(1).max(200),
    body: z.string().trim().max(4000).default(""),
    why: z.string().trim().max(CARD_WHY_MAX).optional(),
    sources: z.array(cardSourceSchema).max(CARD_SOURCES_MAX).default([]),
    replies: z.array(cardReplySchema).max(CARD_REPLIES_MAX).default([]),
    due_at: z.iso.datetime({ offset: true }).optional(),
    show_at: z.iso.datetime({ offset: true }).optional(),
    card_id: z.string().trim().regex(kanban.CARD_ID).optional(),
  })
  .refine((args) => args.kind !== "deadline" || args.due_at !== undefined, {
    message: "a deadline needs due_at",
    path: ["due_at"],
  });
export type RaiseCardArgs = z.infer<typeof raiseCardArgs>;

/** A card a person asked about that is not there, or is already finished. */
export class CardNotFound extends Error {}

/** What the card desk needs from the company's Hermes. */
export interface CardHermes {
  withTask<T>(botId: string, native: string, save: (taskId: string) => Promise<T>): Promise<T>;
  publishRatings(ratings: Record<string, string>): Promise<void>;
  botName(botId: string): Promise<string | null>;
}

type Row = typeof botCard.$inferSelect;
/** What decides who sees a card. */
export type CardAbout = Pick<Row, "botId" | "taskId" | "forUser">;

const toCard = (row: Row): BotCard => ({
  id: row.id,
  botId: row.botId,
  kind: row.kind,
  title: row.title,
  body: row.body,
  why: row.why,
  sources: z.array(cardSourceSchema).catch([]).parse(row.sources),
  replies: row.replies,
  dueAt: row.dueAt?.getTime() ?? null,
  showAt: row.showAt.getTime(),
  rating: row.rating,
  ...(row.reason ? { reason: row.reason } : {}),
  ...(row.reasonNote ? { note: row.reasonNote } : {}),
  ...(row.quieter ? { quieter: true as const } : {}),
  postponed: row.postponed,
  taskId: row.taskId,
  createdAt: row.createdAt.getTime(),
});

/** The date a card must be back before for whoever postponed it. */
const dueOf = (row: Pick<Row, "kind" | "dueAt">): number | null =>
  row.kind === "deadline" ? (row.dueAt?.getTime() ?? null) : null;

type PutOffRow = typeof putOff.$inferSelect;

/** When a card is back for the person who postponed it. */
const backAt = (row: Pick<Row, "kind" | "dueAt">, record: Pick<PutOffRow, "until" | "since">) =>
  returnsAt({ until: record.until.getTime(), since: record.since.getTime() }, dueOf(row));

/**
 * Counted from the latest of its showing, a deadline's date and the time anybody postponed it to, so
 * nobody's postponed card closes before it is back.
 */
const closesAt = (row: Pick<Row, "id" | "kind" | "showAt" | "dueAt">, records: PutOffRow[]) =>
  Math.max(
    row.showAt.getTime(),
    dueOf(row) ?? 0,
    ...records.filter(({ item }) => item === RAISED + row.id).map(({ until }) => until.getTime()),
  ) + CLOSES_AFTER_MS[row.kind];

/** When an open deadline is told again, or null when once is enough. */
const noticeAt = (row: Pick<Row, "kind" | "dueAt" | "toldAt">) => {
  if (row.kind !== "deadline" || !row.dueAt || !row.toldAt) return null;
  const notice = row.dueAt.getTime() - DUE_NOTICE_MS;
  return row.toldAt.getTime() < notice ? notice : null;
};

const ORDER: Record<CardKind, number> = { brief: 0, deadline: 1, follow_up: 2 };

/**
 * What the reader had postponed and is back on top, then the brief, deadlines by how soon they fall
 * due, and the newest follow-ups.
 */
export function cardOrder(a: BotCard, b: BotCard): number {
  if (a.returned !== b.returned) return a.returned ? -1 : 1;
  if (a.kind !== b.kind) return ORDER[a.kind] - ORDER[b.kind];
  if (a.kind === "deadline") return (a.dueAt ?? 0) - (b.dueAt ?? 0);
  return b.showAt - a.showAt;
}

const short = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}...` : text;

/** Each line's titles, newest first and cut short, so a Bot's section stays within its budget. */
const quoted = (titles: readonly string[]) =>
  titles
    .slice(0, 6)
    .map((title) => `"${short(title, 70)}"`)
    .join(", ");

const REASON: Record<CardReason, string> = {
  known: "they knew it already",
  not_mine: "not your job",
  small: "too small",
};
/** The most of the unhelpful cards' line, whose reasons are longer than titles. */
const NOT_HELPFUL_CHARS = 560;

/** The unhelpful cards with what was wrong with them, those with a reason first. */
function notHelpful(cards: readonly Pick<BotCard, "title" | "reason" | "note">[]): string {
  const said = (card: (typeof cards)[number]) =>
    [card.reason ? REASON[card.reason] : null, card.note ? `"${short(card.note, 120)}"` : null]
      .filter(Boolean)
      .join(", ");
  const parts: string[] = [];
  let left = NOT_HELPFUL_CHARS;
  for (const card of [...cards].sort((a, b) => Number(!said(a)) - Number(!said(b)))) {
    const why = said(card);
    const part = `"${short(card.title, 70)}"${why ? ` (${why})` : ""}`;
    if (part.length + 2 > left) break;
    left -= part.length + 2;
    parts.push(part);
  }
  return parts.join(", ");
}

/**
 * Each Bot's section on how people took its cards, in English for the Bot: what they found helpful
 * or not and why, and what they kept postponing. A Bot with nothing rated or postponed gets no
 * section.
 */
export function renderRatings(
  cards: readonly Pick<BotCard, "botId" | "title" | "rating" | "reason" | "note" | "postponed">[],
): Record<string, string> {
  const byBot = new Map<
    string,
    { helpful: string[]; not: (typeof cards)[number][]; postponed: string[] }
  >();
  for (const card of cards) {
    const lines = byBot.get(card.botId) ?? { helpful: [], not: [], postponed: [] };
    if (card.rating === "helpful") lines.helpful.push(card.title);
    else if (card.rating === "not_helpful") lines.not.push(card);
    if (card.postponed > 1) lines.postponed.push(card.title);
    byBot.set(card.botId, lines);
  }
  const sections: Record<string, string> = {};
  for (const [botId, lines] of byBot) {
    const rows = [
      lines.helpful.length > 0 ? `- Helpful: ${quoted(lines.helpful)}` : null,
      lines.not.length > 0 ? `- Not helpful: ${notHelpful(lines.not)}` : null,
      lines.postponed.length > 0 ? `- Postponed more than once: ${quoted(lines.postponed)}` : null,
    ].filter((row): row is string => row !== null);
    if (rows.length === 0) continue;
    sections[botId] = [
      "## How people took your cards",
      "",
      "The company's people rated the cards you raised with raise_card. Raise more like the helpful ones, fewer like the others, and leave out what they keep postponing unless it truly falls due.",
      "",
      ...rows,
    ].join("\n");
  }
  return sections;
}

/** The cards Bots raise, with what people did about each. */
export class CardDesk extends CompanyDesk {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;

  constructor(
    private readonly db: Database,
    private readonly hermes: () => Promise<CardHermes>,
    options: { now?: () => number } = {},
  ) {
    super(options.now);
  }

  /** Times the cards that show later; a card due while the server was away is told now. */
  async start(): Promise<void> {
    this.stopped = false;
    await this.schedule();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /**
   * `raise_card`: the calling Bot's card. An open card of the same kind and title stays as it is:
   * the Bot's own for a brief, any Bot's otherwise, because the morning brief and the memory Bot
   * read the same conversations. A new brief retires the Bot's earlier one. A card from a person's
   * own conversation is for `forUser` alone, and the two kinds never stand in for each other.
   */
  async raise(
    botId: string,
    args: RaiseCardArgs,
    forUser: string | null = null,
  ): Promise<Record<string, unknown>> {
    const now = this.now();
    const showAt = args.show_at ? Math.max(Date.parse(args.show_at), now) : now;
    if (showAt - now > SHOW_LATER_MAX_MS) throw new ToolRefusal("show_at: at most a year from now");
    const save = (taskId: string | null) => this.record(botId, args, taskId, now, showAt, forUser);
    if (!args.card_id) return save(null);
    const hermes = await this.hermes();
    return hermes.withTask(botId, args.card_id, save);
  }

  /**
   * `raise_card` as a Bot calls it: the same, held to one follow-up a week while the people it is
   * for answer none (`isQuiet`). Briefs and dates that fall due always show.
   */
  async raiseByBot(
    botId: string,
    args: RaiseCardArgs,
    forUser: string | null,
  ): Promise<Record<string, unknown>> {
    const quiet = args.kind === "follow_up" ? await this.quietOf(botId, forUser) : null;
    if (quiet && this.now() - quiet.lastAt < QUIETER_EVERY_MS)
      throw new ToolRefusal(
        `Nobody answered your last ${quiet.cards} follow-ups, over two weeks, so you raise one a week until somebody does. Leave this one out, or put it into the next one you raise. A deadline still shows at once, and a question that stops your work goes with escalate.`,
      );
    const raised = await this.raise(botId, args, forUser);
    if (quiet && !quiet.said && raised.raised === true) {
      await this.db
        .update(botCard)
        .set({ quieter: true })
        .where(eq(botCard.id, String(raised.id)));
      this.changed();
    }
    return raised;
  }

  /**
   * The Bot's newest follow-ups for the same readers up to the last one a person rated, postponed or
   * finished: null while they are too few or too young to tell. `said`: one of them told people.
   */
  private async quietOf(
    botId: string,
    forUser: string | null,
  ): Promise<{ cards: number; lastAt: number; said: boolean } | null> {
    const now = this.now();
    const rows = await this.db
      .select()
      .from(botCard)
      .where(
        and(
          eq(botCard.botId, botId),
          eq(botCard.kind, "follow_up"),
          forUser === null ? isNull(botCard.forUser) : eq(botCard.forUser, forUser),
        ),
      )
      .orderBy(desc(botCard.createdAt))
      .limit(50);
    const answered = rows.findIndex((row) => row.rating || row.postponed > 0 || row.doneBy);
    const open = answered === -1 ? rows : rows.slice(0, answered);
    const shown = open.filter((row) => row.showAt.getTime() <= now);
    const [last, first] = [open[0], shown.at(-1)];
    if (!last || !first || shown.length < UNANSWERED_CARDS) return null;
    if (now - first.showAt.getTime() < UNANSWERED_MS) return null;
    return {
      cards: shown.length,
      lastAt: last.createdAt.getTime(),
      said: open.some((row) => row.quieter),
    };
  }

  private async record(
    botId: string,
    args: RaiseCardArgs,
    taskId: string | null,
    now: number,
    showAt: number,
    forUser: string | null,
  ) {
    const sameAudience = forUser === null ? isNull(botCard.forUser) : eq(botCard.forUser, forUser);
    const open = await this.db
      .select({ id: botCard.id, botId: botCard.botId, title: botCard.title })
      .from(botCard)
      .where(
        and(
          eq(botCard.kind, args.kind),
          isNull(botCard.doneAt),
          sameAudience,
          args.kind === "brief" ? eq(botCard.botId, botId) : undefined,
        ),
      );
    const same = open.find(
      (card) => card.title.trim().toLowerCase() === args.title.trim().toLowerCase(),
    );
    if (same)
      return {
        raised: false,
        id: same.id,
        message:
          same.botId === botId
            ? "You already raised this card and it is still open; it stays as it is."
            : "Another Bot already raised this card and it is still open; it stays as it is.",
      };
    const id = newId();
    await this.db.transaction(async (tx) => {
      if (args.kind === "brief")
        await tx
          .update(botCard)
          .set({ doneAt: new Date(now) })
          .where(
            and(
              eq(botCard.botId, botId),
              eq(botCard.kind, "brief"),
              isNull(botCard.doneAt),
              sameAudience,
            ),
          );
      await tx.insert(botCard).values({
        id,
        botId,
        kind: args.kind,
        title: args.title,
        body: args.body,
        why: args.why || null,
        sources: args.sources,
        replies: [...new Set(args.replies)],
        dueAt: args.due_at ? new Date(Date.parse(args.due_at)) : null,
        showAt: new Date(showAt),
        taskId,
        forUser,
        createdAt: new Date(now),
      });
    });
    this.changed();
    void this.schedule();
    return {
      raised: true,
      id,
      message:
        showAt > now
          ? "Raised; it shows on the company's Hub at show_at."
          : "Raised; it shows on the company's Hub now. How people rate it reaches your company facts.",
    };
  }

  /** Whose card it is, or null when no card has that id. */
  async aboutOf(id: string): Promise<CardAbout | null> {
    const [row] = await this.db
      .select({ botId: botCard.botId, taskId: botCard.taskId, forUser: botCard.forUser })
      .from(botCard)
      .where(eq(botCard.id, id))
      .limit(1);
    return row ?? null;
  }

  /**
   * The cards showing now that `seen` lets through, as `viewer` reads them, and how many show
   * later: those a Bot holds back, and those the viewer postponed for themselves.
   */
  async list(
    seen: (card: CardAbout) => boolean = () => true,
    viewer: string | null = null,
  ): Promise<CardList> {
    await this.closeStale();
    const now = this.now();
    const open = await this.db.select().from(botCard).where(isNull(botCard.doneAt));
    const rows = open.filter((row) => seen(row));
    const records = viewer ? await this.postponed(viewer) : [];
    const cards: BotCard[] = [];
    const away: BotCard[] = [];
    for (const row of rows) {
      if (row.showAt.getTime() > now) continue;
      const record = records.find(({ item }) => item === RAISED + row.id);
      const back = record ? backAt(row, record) : null;
      if (back !== null && back > now) away.push({ ...toCard(row), showAt: back });
      else cards.push({ ...toCard(row), ...(record ? { returned: true as const } : {}) });
    }
    return {
      cards: cards.sort(cardOrder),
      later: rows.length - cards.length,
      ...(away.length > 0 ? { putOff: away.sort((a, b) => a.showAt - b.showAt) } : {}),
    };
  }

  /** The open and settled cards people postponed, one person's or everybody's. */
  private postponed(userId?: string): Promise<PutOffRow[]> {
    return this.db
      .select()
      .from(putOff)
      .where(
        and(
          like(putOff.item, `${RAISED}%`),
          userId === undefined ? undefined : eq(putOff.userId, userId),
        ),
      );
  }

  /** A rating with its reason, which only an unhelpful card has. */
  async rate(id: string, said: Omit<RateCardInput, "id">, by: string): Promise<BotCard> {
    const { rating } = said;
    const why = rating === "not_helpful" ? said : null;
    const row = await this.update(id, {
      rating,
      ratedBy: rating ? by : null,
      ratedAt: rating ? new Date(this.now()) : null,
      reason: why?.reason ?? null,
      reasonNote: why?.note || null,
    });
    await this.publishRatings();
    return toCard(row);
  }

  /**
   * Hides the card from `by` until `until`, then shows it and tells them again; everybody else
   * keeps seeing it. The Bot reads how often its cards are postponed, never by whom.
   */
  async postpone(id: string, until: number, by: string): Promise<BotCard> {
    const now = this.now();
    requirePutOffTime(until, now);
    const [current] = await this.db.select().from(botCard).where(eq(botCard.id, id)).limit(1);
    if (!current || current.doneAt) throw new CardNotFound(id);
    await dropOldPutOffs(this.db, by, now);
    const record = { until: new Date(until), since: new Date(now), toldAt: null };
    await this.db
      .insert(putOff)
      .values({ userId: by, item: RAISED + id, ...record })
      .onConflictDoUpdate({ target: [putOff.userId, putOff.item], set: record });
    const row = await this.update(id, { postponed: current.postponed + 1 });
    await this.publishRatings();
    void this.schedule();
    return { ...toCard(row), showAt: backAt(row, record) };
  }

  async done(id: string, by: string): Promise<BotCard> {
    return toCard(await this.update(id, { doneAt: new Date(this.now()), doneBy: by }));
  }

  /** Closes cards whose words no longer hold, for the server that raised them; closed ones stay. */
  async withdraw(ids: readonly string[]): Promise<void> {
    const closed = await this.db
      .update(botCard)
      .set({ doneAt: new Date(this.now()) })
      .where(and(inArray(botCard.id, [...ids]), isNull(botCard.doneAt)))
      .returning({ id: botCard.id });
    if (closed.length > 0) this.changed();
  }

  /** Undoes a done, or the postpone of the person `by`: the card shows to them again now. */
  async restore(id: string, by: string | null): Promise<BotCard> {
    const [current] = await this.db.select().from(botCard).where(eq(botCard.id, id)).limit(1);
    if (!current) throw new CardNotFound(id);
    const records = by && !current.doneAt ? await this.postponed(by) : [];
    const own = records.find(({ item }) => item === RAISED + id);
    const waiting = own !== undefined && backAt(current, own) > this.now();
    if (own && waiting)
      await this.db
        .delete(putOff)
        .where(and(eq(putOff.userId, own.userId), eq(putOff.item, own.item)));
    const [row] = await this.db
      .update(botCard)
      .set({
        doneAt: null,
        doneBy: null,
        postponed: waiting ? Math.max(0, current.postponed - 1) : current.postponed,
      })
      .where(eq(botCard.id, id))
      .returning();
    if (!row) throw new CardNotFound(id);
    this.changed();
    if (waiting) await this.publishRatings();
    void this.schedule();
    return toCard(row);
  }

  async ratings(): Promise<Record<string, string>> {
    const since = new Date(this.now() - RATINGS_SINCE_MS);
    const rows = await this.db
      .select()
      .from(botCard)
      .where(gt(botCard.createdAt, since))
      .orderBy(desc(botCard.createdAt));
    const counted = new Map<string, number>();
    const shown = rows.filter((row) => {
      if (!row.rating && row.postponed < 2) return false;
      const seen = counted.get(row.botId) ?? 0;
      counted.set(row.botId, seen + 1);
      return seen < RATINGS_SHOWN;
    });
    // Every conversation of the Bot reads this, a messaging app's too, so a card from a person's own
    // conversation counts by its kind and never by its title or the sentence said about it.
    return renderRatings(
      shown.map((row) =>
        toCard(
          row.forUser ? { ...row, title: `a private ${row.kind} card`, reasonNote: null } : row,
        ),
      ),
    );
  }

  /** Writes every Bot's ratings section where its new sessions read it. */
  async publishRatings(): Promise<void> {
    const ratings = await this.ratings();
    const hermes = await this.hermes().catch(() => null);
    await hermes?.publishRatings(ratings).catch(() => undefined);
  }

  private async update(id: string, values: Partial<typeof botCard.$inferInsert>): Promise<Row> {
    const [row] = await this.db
      .update(botCard)
      .set(values)
      .where(and(eq(botCard.id, id), isNull(botCard.doneAt)))
      .returning();
    if (!row) throw new CardNotFound(id);
    this.changed();
    return row;
  }

  /** Closes the open cards past their time (`CLOSES_AFTER_MS`). */
  private async closeStale(): Promise<void> {
    const now = this.now();
    const open = await this.db
      .select({ id: botCard.id, kind: botCard.kind, showAt: botCard.showAt, dueAt: botCard.dueAt })
      .from(botCard)
      .where(isNull(botCard.doneAt));
    const records = await this.postponed();
    const stale = open.filter((row) => closesAt(row, records) <= now).map((row) => row.id);
    if (stale.length === 0) return;
    await this.db
      .update(botCard)
      .set({ doneAt: new Date(now) })
      .where(and(inArray(botCard.id, stale), isNull(botCard.doneAt)));
    this.changed();
  }

  /**
   * Closes stale cards and tells people about the cards that show now, then times the next of
   * these moments: a card showing, a deadline told again, a postponed card back, a card closing.
   */
  private async schedule(): Promise<void> {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.closeStale();
    await this.tellDue();
    const now = this.now();
    const open = await this.db.select().from(botCard).where(isNull(botCard.doneAt));
    const records = await this.postponed();
    let next = Infinity;
    for (const row of open)
      for (const moment of [
        row.showAt.getTime(),
        noticeAt(row) ?? Infinity,
        closesAt(row, records),
        ...records.filter(({ item }) => item === RAISED + row.id).map((each) => backAt(row, each)),
      ])
        if (moment > now && moment < next) next = moment;
    if (next === Infinity || this.stopped) return;
    const wait = Math.min(next - now, MAX_TIMER_MS);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.changed();
      void this.schedule();
    }, wait);
    this.timer.unref?.();
  }

  /**
   * Cards showing that were not told yet and deadlines due their second notice, to everybody, and
   * each postponed card that is back, to who postponed it, unless one of the others says it already.
   */
  private async tellDue(): Promise<void> {
    const now = new Date(this.now());
    const showing = await this.db
      .select()
      .from(botCard)
      .where(and(isNull(botCard.doneAt), lte(botCard.showAt, now)));
    const due = showing.filter((row) => {
      const notice = noticeAt(row);
      return row.toldAt === null || (notice !== null && notice <= now.getTime());
    });
    const back = (await this.postponed()).flatMap((record) => {
      const row = showing.find(({ id }) => record.item === RAISED + id);
      return row && record.toldAt === null && backAt(row, record) <= now.getTime()
        ? [{ row, record }]
        : [];
    });
    if (due.length === 0 && back.length === 0) return;
    for (const row of due)
      await this.db.update(botCard).set({ toldAt: now }).where(eq(botCard.id, row.id));
    for (const { record } of back)
      await this.db
        .update(putOff)
        .set({ toldAt: now })
        .where(and(eq(putOff.userId, record.userId), eq(putOff.item, record.item)));
    const hermes = await this.hermes().catch(() => null);
    const told = [
      ...due.map((row) => ({ row, forUser: row.forUser })),
      ...back
        .filter(({ row }) => !due.includes(row))
        .map(({ row, record }) => ({ row, forUser: record.userId })),
    ];
    for (const { row, forUser } of told) {
      let notifier;
      try {
        notifier = notifierFor(this.db);
      } catch {
        continue;
      }
      const botName = (await hermes?.botName(row.botId).catch(() => null)) || row.botId;
      await notifier.hear({
        kind: "note",
        fact: {
          kind: "card",
          ...(forUser ? { forUser } : {}),
          ...(row.taskId ? { onCard: true as const } : {}),
          botId: row.botId,
          botName,
          cardId: row.id,
          card: row.kind,
          title: row.title,
        },
      });
    }
  }
}

export function cardHermes(source: CompanySource): CardHermes {
  let directory: ReturnType<typeof companyDirectory> | undefined;
  return {
    async withTask(botId, native, save) {
      try {
        const taskId = await workerCardId(source, botId, native);
        return await withCompanyCard(source, taskId, async (home, id) => {
          if (id !== native) throw new CardRefused(taskId);
          const result = await onBoard(source, home, { op: "readCard", id }, botId);
          if (result.op !== "readCard") throw new BindingError("mismatch");
          const card = boardValue(result.outcome);
          if (!card || card.id !== id) throw new CardGone(taskId);
          return save(taskId);
        });
      } catch (error) {
        if (error instanceof CardGone || error instanceof CardRefused)
          throw new ToolRefusal("card_id: no matching card is available on this board.");
        throw error;
      }
    },
    async publishRatings(ratings) {
      // The company publisher sends each companion its own sections.
      const hub = await source.hermes();
      const members = new Set((await verifyTargets(hub)).map((bot) => bot.botId));
      const local = Object.fromEntries(Object.entries(ratings).filter(([id]) => members.has(id)));
      await writePromptFile(hub, "card-ratings.json", JSON.stringify(local, null, 2));
    },
    botName: async (botId) =>
      (await (directory ??= companyDirectory(source))).bots.find((bot) => bot.id === botId)?.name ??
      null,
  };
}

const desks = new WeakMap<Database, CardDesk>();

/** The card desk of the installation that owns `db`, made on first use. */
export function cardDesk({ db, hermes, installations }: CompanySource): CardDesk {
  let desk = desks.get(db);
  if (!desk) {
    const source = { db, hermes, ...(installations ? { installations } : {}) };
    desk = new CardDesk(db, async () => cardHermes(source));
    desks.set(db, desk);
  }
  return desk;
}
