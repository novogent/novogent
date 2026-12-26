import type { Database } from "@novogent/db";
import { decision } from "@novogent/db/schema/company";
import { routineReport, routineSetting } from "@novogent/db/schema/routines";
import { and, asc, eq, gte, inArray, isNull, lte, max, ne, sql } from "drizzle-orm";

import { sentAtOnce } from "../company/standing-permissions";
import type { Routine, RoutineResult, RoutineRun, RunDecision } from "../schemas/routines";
import { routineWaits } from "../waiting/holds";

/** What Novogent keeps of a routine: how its results show, who checks them and why it waits. */
interface Stored extends Pick<Routine, "reportsTo" | "report" | "waits" | "group"> {
  result: "card" | "list";
  /** When a run of it last had a send kept as a draft for a person (ms). */
  heldAt?: number;
}
export type StoredResults = ReadonlyMap<string, Stored>;

const DEFAULTS: Stored = { result: "card", reportsTo: null, report: null };
const key = (botId: string, routineId: string) => `${botId}\n${routineId}`;

/** What is kept of every routine that is not on the defaults. */
export async function readResults(db: Database): Promise<StoredResults> {
  const workId = sql<string>`json_extract(${decision.data}, '$.sentIn.id')`;
  const [settings, reports, waits, held] = await Promise.all([
    db.select().from(routineSetting),
    db.select().from(routineReport).where(ne(routineReport.status, "clear")),
    routineWaits(db),
    db
      .select({ botId: decision.botId, routineId: workId, at: max(decision.createdAt) })
      .from(decision)
      .where(
        and(
          eq(decision.kind, "draft"),
          sql`json_extract(${decision.data}, '$.sentIn.kind') = 'routine'`,
        ),
      )
      .groupBy(decision.botId, workId),
  ]);
  const stored = new Map<string, Stored>();
  for (const { botId, routineId, result, reportsTo, groupId, groupMiss } of settings)
    stored.set(key(botId, routineId), {
      ...DEFAULTS,
      result,
      reportsTo,
      ...(groupId ? { group: { id: groupId, miss: groupMiss } } : {}),
    });
  for (const { botId, routineId, status, reviewer, note } of reports) {
    const at = key(botId, routineId);
    if (status !== "clear" && reviewer)
      stored.set(at, { ...(stored.get(at) ?? DEFAULTS), report: { status, by: reviewer, note } });
  }
  for (const [at, wait] of waits) stored.set(at, { ...(stored.get(at) ?? DEFAULTS), waits: wait });
  for (const { botId, routineId, at: heldAt } of held) {
    if (!botId || !heldAt) continue;
    const at = key(botId, routineId);
    stored.set(at, { ...(stored.get(at) ?? DEFAULTS), heldAt: heldAt.getTime() });
  }
  return stored;
}

/** Why Novogent keeps the routine from running; undefined while nothing does. */
export const waitOf = (stored: StoredResults, botId: string, routineId: string) =>
  stored.get(key(botId, routineId))?.waits;

/** Hermes's reason for a run in which every call was refused, which a send kept as a draft is too. */
const ALL_REFUSED = "Every tool call in this run was refused before it ran";
/** Longer than the run that wrote the draft takes; Hermes dates a run by its end. */
const RUN_MS = 60 * 60_000;

/** Whether the run Hermes calls failed did its work: its send waits as a draft for a person. */
export function leftDraft(
  stored: StoredResults,
  botId: string,
  routineId: string,
  { reason, at }: { reason: string; at: number | null },
): boolean {
  const heldAt = stored.get(key(botId, routineId))?.heldAt;
  return (
    heldAt !== undefined && at !== null && reason.startsWith(ALL_REFUSED) && heldAt >= at - RUN_MS
  );
}

/** Who checks a routine's results and where that stands. */
export function reportOf(
  stored: StoredResults,
  botId: string,
  routineId: string,
): Pick<Routine, "reportsTo" | "report"> {
  const { reportsTo, report } = stored.get(key(botId, routineId)) ?? DEFAULTS;
  return { reportsTo, report };
}

/** The group a routine's results go to too, if any. */
export const groupOf = (stored: StoredResults, botId: string, routineId: string) =>
  stored.get(key(botId, routineId))?.group;

/**
 * A routine's result mode: `review` when Hermes hands each result to the Bot (its delivery names
 * the Bot Chat), else what was stored for it, a card by default.
 */
export function resultOf(
  stored: StoredResults,
  routine: { botId: string; id: string; delivery: { chat: boolean } },
): RoutineResult {
  if (routine.delivery.chat) return "review";
  return (stored.get(key(routine.botId, routine.id)) ?? DEFAULTS).result;
}

async function store(
  db: Database,
  botId: string,
  routineId: string,
  set: { result?: "card" | "list"; reportsTo?: string | null },
) {
  await db
    .insert(routineSetting)
    .values({ botId, routineId, result: "card", ...set })
    .onConflictDoUpdate({ target: [routineSetting.botId, routineSetting.routineId], set });
}

/** Keeps a routine's result mode; Hermes's delivery says when its Bot reviews the results. */
export async function saveResult(
  db: Database,
  botId: string,
  routineId: string,
  result: RoutineResult,
): Promise<void> {
  await store(db, botId, routineId, { result: result === "list" ? "list" : "card" });
}

/** Sets the Bot that checks every result of a routine; null leaves problems to the one above. */
export async function saveReportsTo(
  db: Database,
  botId: string,
  routineId: string,
  reportsTo: string | null,
): Promise<void> {
  await store(db, botId, routineId, { reportsTo });
}

/** Drops what is kept of a deleted routine. */
export async function forgetResult(db: Database, botId: string, routineId: string): Promise<void> {
  for (const table of [routineSetting, routineReport])
    await db.delete(table).where(and(eq(table.botId, botId), eq(table.routineId, routineId)));
}

/** The kinds of decision a Bot brings to a person and waits on. */
const BROUGHT = ["escalation", "draft", "takeover", "review"] as const;
/** A decision recorded this soon after a run's end still counts as the run's: its last step. */
const AFTER_END_MS = 5_000;

/**
 * Each run with the decisions its Bot brought to a person while it went on. A decision does not
 * name the session it came from, so a run claims those its Bot recorded between its start and just
 * after its end; one recorded in the Bot's chat at the same moment would be claimed too.
 */
export async function withDecisions<T extends RoutineRun & { botId: string }>(
  db: Database,
  runs: readonly T[],
): Promise<T[]> {
  const timed = runs.filter((run) => run.startedAt !== null && run.outcome !== "running");
  if (timed.length === 0) return [...runs];
  const from = Math.min(...timed.map((run) => run.startedAt ?? 0));
  const to = Math.max(...timed.map((run) => (run.endedAt ?? run.startedAt ?? 0) + AFTER_END_MS));
  const bots = [...new Set(timed.map((run) => run.botId))];
  const rows = await db
    .select({
      id: decision.id,
      botId: decision.botId,
      title: decision.title,
      status: decision.status,
      data: decision.data,
      createdAt: decision.createdAt,
      settledAt: decision.settledAt,
    })
    .from(decision)
    .where(
      and(
        inArray(decision.kind, [...BROUGHT]),
        isNull(decision.forUser),
        inArray(decision.botId, bots),
        gte(decision.createdAt, new Date(from)),
        lte(decision.createdAt, new Date(to)),
      ),
    )
    .orderBy(asc(decision.createdAt));
  return runs.map((run) => {
    if (run.startedAt === null || run.outcome === "running") return run;
    const start = run.startedAt;
    const end = (run.endedAt ?? start) + AFTER_END_MS;
    const decisions: RunDecision[] = rows
      .filter((row) => {
        const at = row.createdAt.getTime();
        return row.botId === run.botId && at >= start && at <= end && !sentAtOnce(row);
      })
      .map((row) => ({ id: row.id, title: row.title, pending: row.status === "pending" }));
    return decisions.length ? { ...run, decisions } : run;
  });
}
