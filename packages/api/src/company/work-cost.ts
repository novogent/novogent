import { BOT_CHAT, readConversationsWith, solePerson } from "@novogent/auth/conversations";
import type { Database } from "@novogent/db";
import { boardRoute, workLink, type CardLocation } from "@novogent/db/schema/goals";
import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import { workUsage as record } from "@novogent/db/schema/work-usage";
import { routines } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, eq, gt, inArray, type SQL } from "drizzle-orm";
import type { z } from "zod";

import type { Access } from "../access/access";
import { seesCard } from "../access/filters";
import type { UsageHistory } from "../schemas/budget";
import type { Topic } from "../schemas/topics";
import {
  COST_RUNS,
  ROUTINE_COST_DAYS,
  WORK_GROUPS,
  type CostlyWork,
  type workCostInputSchema,
  type WorkCost,
  type WorkGroup,
  type WorkLine,
  type WorkUsage,
} from "../schemas/work-cost";
import { runRoutineAction } from "./ability-dispatch";
import { activeBinding } from "./bindings";
import { CardGone } from "./board";
import { cardFor, cardPlaces, cardTime, registerCard } from "./company-board";
import { conversationFor, listTopicRows, topicsFor } from "./conversations";
import { companyHomes, type CompanySource } from "./installations";
import { namedReview } from "./reports";
import { requireRoom, roomFor } from "./rooms";
import { sharedTopic } from "./shared";
import { localDay } from "./usage";
import { refreshWorkUsage } from "./work-usage";

// What one routine, card or conversation cost, and the work a period's usage went to (ADR-024).
// Sums come from the record; names and the right to open come from where each piece of work lies.

type Reader = CompanySource & { access: Access };
type Row = typeof record.$inferSelect;

const DAY_MS = 86_400_000;
const TOP = 10;
/** A day's peak has a cause when one piece of work made at least this much of it. */
const CAUSE_SHARE = 1 / 3;
/** SQLite takes a limited number of values in one statement. */
const IDS_AT_ONCE = 400;

const empty = (): WorkLine => ({
  cost: 0,
  tokens: { input: 0, output: 0, cacheRead: 0, reasoning: 0 },
  calls: 0,
  included: false,
  unpriced: false,
});

function addRow(into: WorkLine, row: Row): void {
  into.cost += row.cost;
  into.calls += row.calls;
  into.tokens.input += row.inputTokens;
  into.tokens.output += row.outputTokens;
  into.tokens.cacheRead += row.cacheReadTokens;
  into.tokens.reasoning += row.reasoningTokens;
  into.included ||= row.included;
  into.unpriced ||= row.unpriced;
}

function sumOf(rows: readonly Row[]): WorkLine {
  const line = empty();
  for (const row of rows) addRow(line, row);
  return line;
}

const tokensOf = ({ tokens }: Pick<WorkLine, "tokens">) => tokens.input + tokens.output;
const costliest = (a: WorkLine, b: WorkLine) => b.cost - a.cost || tokensOf(b) - tokensOf(a);

function grouped<Key extends string>(
  rows: readonly Row[],
  of: (row: Row) => Key,
): Map<Key, [Row, ...Row[]]> {
  const parts = new Map<Key, [Row, ...Row[]]>();
  for (const row of rows) {
    const part = parts.get(of(row));
    if (part) part.push(row);
    else parts.set(of(row), [row]);
  }
  return parts;
}

// ── The usage of a period by its work ─────────────────────────────────────────

const GROUP_OF: Readonly<Record<Row["kind"], WorkGroup>> = {
  chat: "chats",
  topic: "chats",
  routine: "routines",
  card: "cards",
  group: "groups",
  other: "other",
};

/** A group is one piece of work whichever of its Bots answered; all other work is one Bot's. */
const keyOf = (row: Row) =>
  JSON.stringify([row.kind, row.kind === "group" ? "" : row.botId, row.workId]);

type Named = Pick<CostlyWork, "id" | "name" | "review" | "state">;
const closed = (state: "private" | "gone"): Named => ({
  id: null,
  name: null,
  review: null,
  state,
});
const open = (id: string | null, name: string | null): Named => ({
  id,
  name: name?.trim() || null,
  review: null,
  state: "open",
});

/** Names pieces of work for one caller, reading a Bot's topics once however many of them count. */
class Names {
  private readonly topics = new Map<string, Promise<ReadonlyMap<string, Topic>>>();
  private sole: Promise<boolean> | undefined;

  constructor(private readonly source: Reader) {}

  async of(row: Row): Promise<Named> {
    // Hermes keeps nothing of a Bot that was removed, so there is nothing left to open.
    const here = await activeBinding(this.source.db, row.botId).catch(() => null);
    if (!here && row.kind !== "group") return closed("gone");
    if (row.kind === "routine") return this.routine(row);
    if (row.kind === "card") return this.card(row);
    if (row.kind === "group") return this.group(row.workId);
    return this.conversation(row);
  }

  /** Nobody else has an account, so no conversation here is somebody else's. */
  private alone(): Promise<boolean> {
    const { access, db } = this.source;
    return (this.sole ??= solePerson(db).then((id) => id !== null && id === access.person?.id));
  }

  private async routine({ botId, workId }: Row): Promise<Named> {
    if (!this.source.access.may(botId, "assign")) return closed("private");
    const found = await runRoutineAction(this.source, botId, {
      op: "get",
      routineId: workId,
    }).catch(() => null);
    // Out of reach: its page says so and reads it again.
    if (!found) return open(workId, null);
    if (found.op !== "get") return closed("gone");
    const name = routines.routineName(found.value.job);
    return { ...open(workId, name), review: namedReview(found.value.job, name) };
  }

  private async card({ botId, workId }: Row): Promise<Named> {
    const { access, db } = this.source;
    if (!access.may(botId, "assign")) return closed("private");
    const { installationId } = await activeBinding(db, botId);
    const home = (await companyHomes(db)).find((each) => each.id === installationId);
    if (!home) return closed("gone");
    const { id } = await registerCard(this.source, home, workId);
    try {
      return open(id, (await cardFor(this.source, id)).title);
    } catch (error) {
      // Out of reach: its page says so and reads it again.
      return error instanceof CardGone ? closed("gone") : open(id, null);
    }
  }

  private async group(id: string): Promise<Named> {
    const { access } = this.source;
    if (!access.person) return closed("private");
    try {
      const { room } = await roomFor(this.source, await this.source.hermes(), id);
      return open(id, room.name);
    } catch {
      return closed((await this.alone()) ? "gone" : "private");
    }
  }

  private async conversation({ botId, kind, workId }: Row): Promise<Named> {
    const { access, db } = this.source;
    const { person } = access;
    if (!person || !access.may(botId, "talk")) return closed("private");
    const alone = await this.alone();
    if (kind === "chat") {
      const { main } = await readConversationsWith(db, person.id, botId);
      const own = main === workId || (workId === BOT_CHAT && alone);
      return own ? open(null, null) : closed(alone ? "gone" : "private");
    }
    const topic = (await this.topicsOf(botId)).get(workId);
    return topic ? open(workId, topic.title) : closed(alone ? "gone" : "private");
  }

  /** The Bot's topics the caller reads, as their list shows them. */
  private topicsOf(botId: string): Promise<ReadonlyMap<string, Topic>> {
    const held = this.topics.get(botId);
    if (held) return held;
    const read = Promise.all([false, true].map((kept) => listTopicRows(this.source, botId, kept)))
      .then((lists) => topicsFor(this.source, botId, lists.flat()))
      .catch((): Topic[] => [])
      .then((topics) => new Map(topics.map((topic) => [topic.id, topic])));
    this.topics.set(botId, read);
    return read;
  }
}

/**
 * The period's usage by the work it was for. `history` is Hermes's own count of the same period,
 * read after the record: what the record names no work for stays in "other" and is never spread.
 */
export async function usageByWork(
  source: Reader,
  history: UsageHistory,
  now = Date.now(),
): Promise<WorkUsage> {
  const { access, db } = source;
  const { days, missing, total } = history;
  const rows = (
    await db
      .select()
      .from(record)
      .where(gt(record.startedAt, new Date(now - days * DAY_MS)))
  ).filter((row) => access.sees(row.botId) && !missing.includes(row.botId));

  const lines = new Map<WorkGroup, WorkLine>(WORK_GROUPS.map((kind) => [kind, empty()]));
  const lineOf = (kind: WorkGroup) => lines.get(kind) ?? empty();
  for (const row of rows) addRow(lineOf(GROUP_OF[row.kind]), row);

  const rest = lineOf("other");
  const unnamed = (line: Omit<WorkLine, "included" | "unpriced">, named: WorkLine) => {
    const left = (all: number, part: number) => Math.max(0, all - part);
    const calls = left(line.calls, named.calls);
    const cost = left(line.cost, named.cost);
    rest.cost += cost;
    rest.calls += calls;
    rest.tokens.input += left(line.tokens.input, named.tokens.input);
    rest.tokens.output += left(line.tokens.output, named.tokens.output);
    rest.tokens.cacheRead += left(line.tokens.cacheRead, named.tokens.cacheRead);
    rest.tokens.reasoning += left(line.tokens.reasoning, named.tokens.reasoning);
    if (calls > 0 && cost === 0) rest.unpriced = true;
  };
  const byBot = grouped(rows, (row) => row.botId);
  const hermes = new Map(history.byBot.map((line) => [line.botId, line]));
  let deleted = 0;
  for (const botId of new Set([...byBot.keys(), ...hermes.keys()])) {
    const known = sumOf(byBot.get(botId) ?? []);
    const counted = hermes.get(botId) ?? empty();
    unnamed(counted, known);
    deleted += Math.max(0, known.cost - counted.cost);
  }
  unnamed(history.memory, empty());
  unnamed(history.apps, empty());

  const works = grouped(
    rows.filter((row) => row.kind !== "other"),
    keyOf,
  );
  const top = [...works.entries()]
    .map(([key, parts]) => ({ key, line: sumOf(parts) }))
    .filter(({ line }) => line.calls > 0)
    .sort((a, b) => costliest(a.line, b.line))
    .slice(0, TOP);
  const causes = peakDays(history.byDay, localDay(now, 0).slice(0, 7)).flatMap(({ day, cost }) => {
    const [first] = [...works.entries()]
      .map(([key, parts]) => ({
        key,
        line: sumOf(parts.filter((row) => localDay(row.startedAt.getTime(), 0) === day)),
      }))
      .sort((a, b) => costliest(a.line, b.line));
    return first && first.line.cost >= cost * CAUSE_SHARE ? [{ day, ...first }] : [];
  });

  const names = new Names(source);
  const named = new Map<string, Promise<Omit<CostlyWork, keyof WorkLine>>>();
  const describe = (key: string) => {
    const parts = works.get(key);
    if (!parts) throw new Error("A piece of work without its rows");
    const [{ kind }] = parts;
    const held =
      named.get(key) ??
      names.of(parts[0]).then((name) => ({
        ...name,
        kind: kind === "other" ? ("topic" as const) : kind,
        botIds: [...grouped(parts, (row) => row.botId)]
          .map(([botId, of]) => ({ botId, line: sumOf(of) }))
          .sort((a, b) => costliest(a.line, b.line))
          .map(({ botId }) => botId),
      }));
    named.set(key, held);
    return held;
  };
  return {
    days,
    total,
    byKind: WORK_GROUPS.map((kind) => ({ kind, ...lineOf(kind) })),
    top: await Promise.all(
      top.map(async ({ key, line }) => ({ ...line, ...(await describe(key)) })),
    ),
    causes: await Promise.all(
      causes.map(async ({ day, key, line }) => ({
        day,
        work: { ...line, ...(await describe(key)) },
      })),
    ),
    // Two readings of the same sums differ by a rounding, which is no deleted conversation.
    deleted: deleted >= 0.005 ? deleted : 0,
    missing,
  };
}

/** The costliest day of the period and the costliest of `month`, once when they are the same. */
function peakDays(days: UsageHistory["byDay"], month: string): UsageHistory["byDay"] {
  const peak = (among: UsageHistory["byDay"]) =>
    among.reduce<UsageHistory["byDay"][number] | null>(
      (best, day) => (day.cost > (best?.cost ?? 0) ? day : best),
      null,
    );
  const found = [peak(days), peak(days.filter(({ day }) => day.startsWith(`${month}-`)))];
  return [...new Set(found)].filter((day) => day !== null);
}

// ── One piece of work ─────────────────────────────────────────────────────────

function costOf(
  access: Access,
  rows: readonly Row[],
  { days = null, time = null }: Partial<Pick<WorkCost, "days" | "time">> = {},
  now = Date.now(),
): WorkCost {
  const since = days === null ? 0 : now - days * DAY_MS;
  const runs = [...grouped(rows, (row) => `${row.botId}/${row.root}`).values()].map((parts) => {
    const own = parts.find((row) => row.sessionId === row.root) ?? parts[0];
    const ended = parts.map((row) => row.endedAt?.getTime() ?? null);
    return {
      parts,
      startedAt: Math.min(...parts.map((row) => row.startedAt.getTime())),
      endedAt: ended.includes(null) ? null : Math.max(...ended.map((at) => at ?? 0)),
      model: own.model,
      id: own.root,
      botId: own.botId,
    };
  });
  // A run counts with all its helpers or not at all, so the sum is that of the runs it names.
  const counted = runs.filter((run) => run.startedAt > since);
  const within = counted.flatMap((run) => run.parts);
  const seen = (botId: string) => (access.sees(botId) ? botId : "");
  return {
    days,
    total: sumOf(within),
    helpers: sumOf(within.filter((row) => row.helper)),
    runs: counted.length,
    latest: runs
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, COST_RUNS)
      .map(({ parts, botId, ...run }) => ({
        ...sumOf(parts),
        ...run,
        botId: seen(botId) || null,
      })),
    byBot: [...grouped(within, (row) => seen(row.botId))]
      .map(([botId, parts]) => ({ ...sumOf(parts), botId: botId || null }))
      .sort(costliest),
    byModel: [...grouped(within, (row) => `${row.service}\u0000${row.model}`).values()]
      .map((parts) => ({ ...sumOf(parts), model: parts[0].model, service: parts[0].service }))
      .sort(costliest),
    time,
  };
}

const rowsOf = (db: Database, where: SQL | undefined) => db.select().from(record).where(where);

/** The rows of the cards at `places`; a card's id is only its own on the board of its computer. */
async function cardRows(db: Database, places: readonly CardLocation[]): Promise<Row[]> {
  if (places.length === 0) return [];
  const bots = await db
    .select({ botId: botBinding.botId, installationId: botBinding.installationId })
    .from(botBinding)
    .where(inArray(botBinding.installationId, [...new Set(places.map((at) => at.installationId))]));
  const homes = new Map<string, string[]>();
  for (const { botId, installationId } of bots)
    homes.set(botId, [...(homes.get(botId) ?? []), installationId]);
  const wanted = new Set(places.map((at) => `${at.installationId}/${at.cardId}`));
  const cards = [...new Set(places.map((at) => at.cardId))];
  const rows: Row[] = [];
  for (let i = 0; i < cards.length; i += IDS_AT_ONCE)
    rows.push(
      ...(await rowsOf(
        db,
        and(eq(record.kind, "card"), inArray(record.workId, cards.slice(i, i + IDS_AT_ONCE))),
      )),
    );
  return rows.filter((row) =>
    homes.get(row.botId)?.some((installation) => wanted.has(`${installation}/${row.workId}`)),
  );
}

/** The person's main chat with the Bot as the record names it; reading a cost opens none. */
async function mainChat(db: Database, botId: string, userId: string): Promise<string | null> {
  const { main } = await readConversationsWith(db, userId, botId);
  return main ?? ((await solePerson(db)) === userId ? BOT_CHAT : null);
}

/** Where the cards handed over for a project lie, those of Bots the caller may give work alone. */
async function projectPlaces({ access, db }: Reader, project: string): Promise<CardLocation[]> {
  const links = (await db.select().from(workLink).where(eq(workLink.projectId, project))).filter(
    (link) => seesCard(access, { botId: link.assignee }),
  );
  const ids = links.map((link) => link.cardId);
  const places: CardLocation[] = [];
  for (let i = 0; i < ids.length; i += IDS_AT_ONCE) {
    const routes = await db
      .select()
      .from(boardRoute)
      .where(inArray(boardRoute.id, ids.slice(i, i + IDS_AT_ONCE)));
    for (const { installationId, cardId, previous } of routes)
      places.push({ installationId, cardId }, ...previous);
  }
  const routed = new Set(places.map((at) => at.cardId));
  const [primary] = await db
    .select({ id: hermesInstallation.id })
    .from(hermesInstallation)
    .where(eq(hermesInstallation.primary, true));
  // A card of the company's own board has no route until somebody opens it, and keeps its own id.
  if (primary)
    for (const cardId of ids)
      if (!routed.has(cardId) && !cardId.startsWith("c~"))
        places.push({ installationId: primary.id, cardId });
  return places;
}

/**
 * What one piece of work cost, for whoever may read it: a routine's and a card's follow the right to
 * give the Bot work, a conversation's belong to whoever is in it. Anything else does not exist.
 */
export async function workCost(
  source: Reader,
  input: z.output<typeof workCostInputSchema>,
): Promise<WorkCost> {
  const { access, db } = source;
  switch (input.kind) {
    case "routine": {
      access.require(input.botId, "assign");
      await refreshWorkUsage(source, input.botId);
      const rows = await rowsOf(
        db,
        and(eq(record.botId, input.botId), eq(record.kind, "routine"), eq(record.workId, input.id)),
      );
      return costOf(access, rows, { days: ROUTINE_COST_DAYS });
    }
    case "card": {
      const card = await cardFor(source, input.id).catch((error: unknown) => {
        throw error instanceof CardGone ? new ORPCError("NOT_FOUND") : error;
      });
      await refreshWorkUsage(source, card.botId ?? undefined);
      const places = await cardPlaces(source, input.id);
      const [rows, time] = await Promise.all([
        cardRows(db, places),
        cardTime(source, places).catch(() => null),
      ]);
      return costOf(access, rows, { time });
    }
    case "project": {
      await refreshWorkUsage(source);
      return costOf(access, await cardRows(db, await projectPlaces(source, input.id)));
    }
    case "group": {
      await requireRoom(source, input.id);
      await refreshWorkUsage(source);
      const rows = await rowsOf(db, and(eq(record.kind, "group"), eq(record.workId, input.id)));
      return costOf(access, rows);
    }
    case "chat": {
      const { id } = access.requirePerson();
      const shared =
        input.topic !== null && (await sharedTopic(db, access, input.botId, input.topic));
      if (!shared) access.require(input.botId, "message");
      const session = shared
        ? input.topic
        : input.topic === null
          ? await mainChat(db, input.botId, id)
          : await conversationFor(source, input.botId, id, input.topic);
      if (session === null) return costOf(access, []);
      await refreshWorkUsage(source, input.botId);
      const rows = await rowsOf(
        db,
        and(
          eq(record.botId, input.botId),
          inArray(record.kind, ["chat", "topic"]),
          eq(record.workId, session),
        ),
      );
      return costOf(access, rows);
    }
  }
}
