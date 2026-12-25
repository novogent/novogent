import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { STARTS_LIMIT, unattendedStart, workHour, workLimit } from "@novogent/db/schema/limits";
import { workHold } from "@novogent/db/schema/waiting";
import { and, asc, desc, eq, gt, gte, inArray, lt, min, sql } from "drizzle-orm";

import type { Access } from "../access/access";
import { notifierFor } from "../push/notifier";
import { workLimitValuesSchema, type WorkLimitValues } from "../schemas/limit-values";
import type { NoteFact } from "../schemas/notifications";
import { dayKey, dayStart, weekFrom, weekStart, addDays } from "../schemas/time-zone";
import { DEFAULT_STARTS, type LimitScope, type WorkLimits } from "../schemas/work-limits";
import { coveredBy, ruleIdOf, scopeOfRule } from "./budget";
import { companyZone } from "./clock";
import { CompanyDesk } from "./desk";
import { companyDirectory, type CompanySource } from "./installations";
import { reportingLines } from "./organization";
import { holdAt } from "../waiting/holds";
import type { WorkNamer } from "./work-cost";
import { refreshWorkUsage, unreadWork } from "./work-usage";

// Limits on work (ADR-024): a model on a plan costs nothing in Hermes's accounts, so no budget in
// dollars stops a loop there. The server counts the turns nobody started and the tokens of a day or
// a week. At a limit the repair desk (waiting/desk.ts) holds routines and cards, and Hermes refuses
// a start that comes all the same; what runs finishes and chats go on. Every figure is what was
// read, so one that cannot be read counts less and never holds a Bot.

const DAY_MS = 86_400_000;
const KEEP_STARTS_MS = 2 * DAY_MS;
const USUAL_DAYS = 28;
/** While a limit on use exists the record of what was used is read this often. */
const FRESH_MS = 60_000;

export const WORK_LIMIT = "limit";

type LimitRow = typeof workLimit.$inferSelect;
type StartKind = (typeof unattendedStart.$inferSelect)["kind"];

const isNumber = (value: number | null): value is number => value !== null;
const idOf = ({ of, botId, team }: LimitScope) =>
  of === "starts" ? STARTS_LIMIT : ruleIdOf({ botId, team });

/** Which limit an id names. */
export const scopeOfLimit = (id: string): LimitScope =>
  id === STARTS_LIMIT
    ? { of: "starts", botId: null, team: null }
    : { of: "use", ...scopeOfRule(id) };

const valuesOf = ({ amount, period, extra, extraUntil }: LimitRow): WorkLimitValues => ({
  amount,
  period,
  extra,
  extraUntil: extraUntil?.getTime() ?? null,
});

/** The limit on starts nobody set. */
const DEFAULT: WorkLimitValues = {
  amount: DEFAULT_STARTS,
  period: "day",
  extra: 0,
  extraUntil: null,
};

export const limitValues = (value: unknown) =>
  workLimitValuesSchema.nullable().catch(null).parse(value);

/** Writes a limit, or removes it with `next` null, and its audit entry, inside `tx`. */
export async function writeLimitIn(
  tx: Tx,
  actor: Actor,
  id: string,
  next: WorkLimitValues | null,
  { undoes = null, now = Date.now() }: { undoes?: string | null; now?: number } = {},
): Promise<string | null> {
  const [row] = await tx.select().from(workLimit).where(eq(workLimit.id, id));
  const before = row ? valuesOf(row) : id === STARTS_LIMIT ? DEFAULT : null;
  if (JSON.stringify(before) === JSON.stringify(next)) return null;
  const at = await entryMoment(tx, now);
  if (next) {
    const { botId, team } = scopeOfLimit(id);
    const set = {
      ...next,
      extraUntil: next.extraUntil === null ? null : new Date(next.extraUntil),
      // Whether it is reached is measured again against the new number.
      reachedAt: null,
      updatedAt: at,
      updatedBy: actor.kind === "person" ? actor.id : null,
    };
    await tx
      .insert(workLimit)
      .values({ id, botId, team, ...set })
      .onConflictDoUpdate({ target: workLimit.id, set });
  } else await tx.delete(workLimit).where(eq(workLimit.id, id));
  return recordChange(tx, {
    actor,
    at,
    subject: WORK_LIMIT,
    subjectId: id,
    before,
    after: next,
    undoes,
  });
}

interface Standing {
  id: string;
  used: number;
  extra: number;
  reachedAt: number | null;
  until: number | null;
  top: { kind: "routine" | "card"; botId: string; workId: string; used: number } | null;
}

export interface LimitSources {
  db: Database;
  bots(): Promise<string[]>;
  /** Brings the record of use up to date; it never rejects. */
  refresh(): Promise<void>;
  /** The Bots whose use could not be read the last time. */
  unread(): string[];
  tell(eventId: string, fact: Extract<NoteFact, { kind: "budget" }>): void;
  botName(botId: string): Promise<string>;
  now?: () => number;
}

export class WorkLimitDesk extends CompanyDesk {
  private tail: Promise<unknown> = Promise.resolve();
  private readonly moved = new Set<() => void>();

  constructor(private readonly sources: LimitSources) {
    super(sources.now);
  }

  private get db() {
    return this.sources.db;
  }

  private exclusive<T>(run: () => Promise<T>): Promise<T> {
    const work = this.tail.then(run, run);
    this.tail = work.catch(() => undefined);
    return work;
  }

  /** Called when a limit is reached or has room again, or a start was refused. */
  whenMoved(listener: () => void): void {
    this.moved.add(listener);
  }

  private settle(): void {
    this.changed();
    for (const listener of this.moved) listener();
  }

  // ── Starts ────────────────────────────────────────────────────────────────

  /**
   * Counts a start nobody made and answers why it has to wait; null when it may run. `turn` names
   * the start: its gate asks again and again, and a run goes on in further turns.
   */
  admit(
    botId: string,
    { turn, kind, workId }: { turn: string; kind: StartKind; workId: string },
  ): Promise<string | null> {
    return this.exclusive(async () => {
      const at = and(eq(unattendedStart.botId, botId), eq(unattendedStart.turn, turn));
      const [known] = await this.db.select().from(unattendedStart).where(at);
      if (known && !known.refused) return null;
      const now = this.now();
      const held = (await this.passed(botId, kind, workId)) ? null : await this.reachedFor(botId);
      const refused = held !== null;
      await this.db
        .insert(unattendedStart)
        .values({ botId, turn, kind, workId, refused, at: new Date(now) })
        .onConflictDoUpdate({
          target: [unattendedStart.botId, unattendedStart.turn],
          set: { refused },
        });
      await this.db
        .delete(unattendedStart)
        .where(lt(unattendedStart.at, new Date(now - KEEP_STARTS_MS)));
      if (!refused) {
        await this.measure();
        return null;
      }
      if (!known) this.settle();
      const until = held.until
        ? ` It may start again at ${new Date(held.until).toISOString()}.`
        : "";
      return (
        (held.id === STARTS_LIMIT
          ? "The owners' limit on work that starts without a person is reached for the last 24 hours."
          : "The owners' limit on how much this Bot may use is reached.") +
        `${until} Routines, cards and questions between Bots wait until then; a person's message is still answered.`
      );
    });
  }

  /** A person ran the waiting routine or card all the same. */
  private async passed(botId: string, kind: StartKind, workId: string): Promise<boolean> {
    if (kind === "teammate" || kind === "wait") return false;
    const [hold] = await this.db
      .select({ state: workHold.state })
      .from(workHold)
      .where(holdAt({ botId, kind, workId }));
    return hold?.state === "passed";
  }

  /** The routines and cards whose start was refused since `since`, by `<bot>\n<kind>\n<work>`. */
  async refusedSince(since: number): Promise<Map<string, Date>> {
    const rows = await this.db
      .select()
      .from(unattendedStart)
      .where(
        and(
          eq(unattendedStart.refused, true),
          inArray(unattendedStart.kind, ["routine", "card"]),
          gte(unattendedStart.at, new Date(since)),
        ),
      )
      .orderBy(desc(unattendedStart.at));
    return new Map(rows.map((row) => [`${row.botId}\n${row.kind}\n${row.workId}`, row.at]));
  }

  // ── Measuring ─────────────────────────────────────────────────────────────

  private async rows(): Promise<LimitRow[]> {
    return this.db.select().from(workLimit).orderBy(asc(workLimit.id));
  }

  private async reachedFor(botId: string): Promise<Standing | null> {
    const lines = await reportingLines(this.db);
    for (const row of await this.rows())
      if (row.reachedAt && (row.id === STARTS_LIMIT || coveredBy(row, [botId], lines).length > 0))
        return this.standing(row, [botId]);
    return null;
  }

  private extraOf(row: LimitRow): number {
    return row.extraUntil && row.extraUntil.getTime() > this.now() ? row.extra : 0;
  }

  /** When the period of a limit on use began and when it ends, on the company's clock. */
  private async period(row: LimitRow): Promise<{ from: number; to: number }> {
    const zone = await companyZone(this.db);
    const now = this.now();
    if (row.period === "week") {
      const from = weekStart(now, zone);
      return { from, to: weekFrom(from, 1, zone) };
    }
    const today = dayKey(now, zone);
    return { from: dayStart(today, zone), to: dayStart(addDays(today, 1), zone) };
  }

  private async standing(row: LimitRow, bots: readonly string[]): Promise<Standing> {
    const base = {
      id: row.id,
      extra: this.extraOf(row),
      reachedAt: row.reachedAt?.getTime() ?? null,
    };
    return row.id === STARTS_LIMIT
      ? { ...base, ...(await this.starts(row, base.extra)) }
      : { ...base, ...(await this.use(row, bots)) };
  }

  private async starts(
    row: LimitRow,
    extra: number,
  ): Promise<Pick<Standing, "used" | "until" | "top">> {
    const rows = await this.db
      .select()
      .from(unattendedStart)
      .where(
        and(
          eq(unattendedStart.refused, false),
          gt(unattendedStart.at, new Date(this.now() - DAY_MS)),
        ),
      )
      .orderBy(asc(unattendedStart.at));
    const sums = new Map<string, NonNullable<Standing["top"]>>();
    for (const { botId, kind, workId } of rows) {
      if (kind === "teammate" || kind === "wait") continue;
      const key = JSON.stringify([botId, kind, workId]);
      const sum = sums.get(key) ?? { kind, botId, workId, used: 0 };
      sums.set(key, { ...sum, used: sum.used + 1 });
    }
    const [top = null] = [...sums.values()].sort((a, b) => b.used - a.used);
    // Once reached it opens again below the limit, so one start that ages out does not reopen it.
    const over = row.amount === null ? 0 : rows.length - roomAgain(row.amount + extra);
    const last = over > 0 ? rows[over - 1] : undefined;
    return {
      used: rows.length,
      top,
      until: row.reachedAt && last ? last.at.getTime() + DAY_MS : null,
    };
  }

  private async use(
    row: LimitRow,
    bots: readonly string[],
  ): Promise<Pick<Standing, "used" | "until" | "top">> {
    const { from, to } = await this.period(row);
    // The workspace's counts a Bot out of reach and one deleted today, too.
    const covered =
      row.botId || row.team ? coveredBy(row, bots, await reportingLines(this.db)) : null;
    const within = and(
      gte(workHour.hour, new Date(from)),
      covered ? inArray(workHour.botId, covered.length > 0 ? covered : [""]) : undefined,
    );
    const [sum] = await this.db
      .select({ tokens: sql<number>`coalesce(sum(${workHour.tokens}), 0)` })
      .from(workHour)
      .where(within);
    const tokens = sql<number>`sum(${workHour.tokens})`;
    const [top] = await this.db
      .select({ botId: workHour.botId, kind: workHour.kind, workId: workHour.workId, used: tokens })
      .from(workHour)
      .where(and(within, inArray(workHour.kind, ["routine", "card"])))
      .groupBy(workHour.botId, workHour.kind, workHour.workId)
      .orderBy(desc(tokens))
      .limit(1);
    return {
      used: Number(sum?.tokens ?? 0),
      until: row.reachedAt ? to : null,
      top:
        top && (top.kind === "routine" || top.kind === "card")
          ? { kind: top.kind, botId: top.botId, workId: top.workId, used: Number(top.used) }
          : null,
    };
  }

  /** Compares each limit with what was counted, and holds or releases when one was crossed. */
  private async measure(): Promise<void> {
    const bots = await this.sources.bots().catch((): string[] => []);
    const rows = await this.rows();
    if (!rows.some((row) => row.id === STARTS_LIMIT)) rows.push(this.unset());
    let crossed = false;
    for (const row of rows) {
      const { used, extra } = await this.standing(row, bots);
      const allowed = row.amount === null ? null : row.amount + extra;
      const line =
        allowed === null || !row.reachedAt || row.id !== STARTS_LIMIT
          ? allowed
          : roomAgain(allowed) + 1;
      const reached = line !== null && used >= line;
      if (reached === (row.reachedAt !== null)) continue;
      const reachedAt = reached ? new Date(this.now()) : null;
      await this.db
        .insert(workLimit)
        .values({ ...row, reachedAt })
        .onConflictDoUpdate({ target: workLimit.id, set: { reachedAt } });
      crossed = true;
      if (reachedAt && isNumber(allowed)) await this.tell(row, used, allowed, reachedAt);
    }
    if (crossed) this.settle();
  }

  private unset(): LimitRow {
    return {
      id: STARTS_LIMIT,
      botId: null,
      team: null,
      ...DEFAULT,
      extraUntil: null,
      reachedAt: null,
      updatedAt: new Date(this.now()),
      updatedBy: null,
    };
  }

  private async tell(row: LimitRow, used: number, allowed: number, at: Date): Promise<void> {
    const { botId, team } = row;
    this.sources.tell(JSON.stringify(["limit", row.id, at.getTime()]), {
      kind: "budget",
      botId: botId ?? "",
      botName: botId ? await this.sources.botName(botId) : "",
      team: team ?? "",
      teamName: "",
      event: "waits",
      limit: { of: row.id === STARTS_LIMIT ? "starts" : row.period, used, allowed },
      spentCents: 0,
      limitCents: 0,
      plan: null,
    });
  }

  /** The Bots whose unattended work waits now, each with when it starts again by itself. */
  waiting(): Promise<{ since: number; bots: Map<string, Date | null> }> {
    return this.exclusive(async () => {
      const uses = (await this.rows()).some((row) => row.id !== STARTS_LIMIT);
      // The first reading goes back over a year, and a limit does not wait for it.
      if (uses) void this.sources.refresh();
      await this.measure();
      const reached = (await this.rows()).filter((row) => row.reachedAt !== null);
      const waits = new Map<string, Date | null>();
      if (reached.length === 0) return { since: this.now(), bots: waits };
      const all = await this.sources.bots();
      const lines = await reportingLines(this.db);
      for (const row of reached) {
        const { until } = await this.standing(row, all);
        for (const botId of row.id === STARTS_LIMIT ? all : coveredBy(row, all, lines)) {
          const known = waits.get(botId);
          const later = known && until !== null && known.getTime() > until ? known : null;
          waits.set(botId, later ?? (until === null ? null : new Date(until)));
        }
      }
      return {
        since: Math.min(...reached.map((row) => row.reachedAt?.getTime() ?? this.now())),
        bots: waits,
      };
    });
  }

  // ── What a person sees and does ───────────────────────────────────────────

  async view(access: Access, names: WorkNamer): Promise<WorkLimits> {
    const bots = await this.sources.bots().catch((): string[] => []);
    const rows = await this.rows();
    const topOf = async ({ top, reachedAt }: Standing) => {
      if (!top || reachedAt === null || !access.sees(top.botId)) return null;
      const { id, name, state } = await names(top);
      const open = state === "open";
      return {
        kind: top.kind,
        botId: top.botId,
        used: top.used,
        id: open ? id : null,
        name: open ? name : null,
      };
    };
    const seen = async (row: LimitRow) => {
      const standing = await this.standing(row, bots);
      const { used, extra, reachedAt, until } = standing;
      return { used, extra, reachedAt, until, top: await topOf(standing) };
    };
    const starts = rows.find((row) => row.id === STARTS_LIMIT) ?? this.unset();
    const lines = await reportingLines(this.db);
    const uses: WorkLimits["uses"] = [];
    for (const row of rows) {
      const { id, botId, team, amount, period } = row;
      if (id === STARTS_LIMIT || amount === null) continue;
      if (botId !== null && !access.sees(botId)) continue;
      // A team's use adds up its Bots, so it is shown only to someone who sees each of them.
      if (team !== null && !coveredBy(row, bots, lines).every((id) => access.sees(id))) continue;
      uses.push({ botId, team, amount, period, ...(await seen(row)) });
    }
    return {
      starts: { amount: starts.amount, ...(await seen(starts)) },
      uses,
      usual: (await this.usual()).filter(({ botId }) => access.sees(botId)),
      unread: uses.length > 0 ? this.sources.unread().filter((botId) => access.sees(botId)) : [],
    };
  }

  /** What each Bot used on an ordinary day of the four weeks before today. */
  private async usual(): Promise<WorkLimits["usual"]> {
    const zone = await companyZone(this.db);
    const today = dayKey(this.now(), zone);
    const to = dayStart(today, zone);
    const rows = await this.db
      .select({
        botId: workHour.botId,
        first: min(workHour.hour),
        tokens: sql<number>`sum(${workHour.tokens})`,
      })
      .from(workHour)
      .where(
        and(
          gte(workHour.hour, new Date(dayStart(addDays(today, -USUAL_DAYS), zone))),
          lt(workHour.hour, new Date(to)),
        ),
      )
      .groupBy(workHour.botId);
    return rows.flatMap(({ botId, first, tokens }) =>
      first
        ? [
            {
              botId,
              tokens: Math.round(
                Number(tokens) / Math.max(1, Math.ceil((to - first.getTime()) / DAY_MS)),
              ),
            },
          ]
        : [],
    );
  }

  /** Sets a limit, turns the one on starts off, or removes one on use; an entry with its undo. */
  set(
    actor: Actor,
    scope: LimitScope,
    { amount, period }: Pick<WorkLimitValues, "amount" | "period">,
  ): Promise<void> {
    const starts = scope.of === "starts";
    const next =
      amount === null && !starts
        ? null
        : { amount, period: starts ? ("day" as const) : period, extra: 0, extraUntil: null };
    return this.write(actor, idOf(scope), next);
  }

  /** Allows half as much again until the period, or for starts the next 24 hours, ends. */
  async allowMore(actor: Actor, scope: LimitScope): Promise<boolean> {
    const id = idOf(scope);
    const row = (await this.rows()).find((each) => each.id === id);
    if (!row?.reachedAt || row.amount === null) return false;
    const until = id === STARTS_LIMIT ? this.now() + DAY_MS : (await this.period(row)).to;
    await this.write(actor, id, {
      amount: row.amount,
      period: row.period,
      extra: this.extraOf(row) + Math.ceil(row.amount / 2),
      extraUntil: until,
    });
    return true;
  }

  private async write(actor: Actor, id: string, next: WorkLimitValues | null): Promise<void> {
    await this.db.transaction((tx) => writeLimitIn(tx, actor, id, next, { now: this.now() }), {
      behavior: "immediate",
    });
    await this.applyNow();
  }

  /** Measures and applies the limits at once, also after an undo wrote one. */
  async applyNow(): Promise<void> {
    if ((await this.rows()).some((row) => row.id !== STARTS_LIMIT)) await this.sources.refresh();
    await this.exclusive(() => this.measure());
    this.settle();
  }
}

/** How many starts leave room again under a limit of `allowed` that was reached. */
const roomAgain = (allowed: number) => allowed - Math.max(1, Math.floor(allowed / 10));

const desks = new WeakMap<Database, WorkLimitDesk>();

/** The company's one desk for its limits on work. */
export function workLimitDesk({ db, hermes, installations }: CompanySource): WorkLimitDesk {
  const known = desks.get(db);
  if (known) return known;
  const source: CompanySource = { db, hermes, installations };
  const desk = new WorkLimitDesk({
    db,
    bots: async () => (await companyDirectory(source)).bots.map((bot) => bot.id),
    refresh: () => refreshWorkUsage(source, undefined, { fresh: FRESH_MS }),
    unread: () => unreadWork(db),
    tell: (eventId, fact) => void notifierFor(db).hear({ kind: "note", eventId, fact }),
    botName: async (botId) =>
      (await companyDirectory(source)).bots.find(({ id }) => id === botId)?.name ?? botId,
  });
  desks.set(db, desk);
  return desk;
}
