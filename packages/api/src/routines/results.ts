import type { Database } from "@novogent/db";
import { decision } from "@novogent/db/schema/company";
import { routineSetting } from "@novogent/db/schema/routines";
import { and, asc, eq, gte, inArray, isNull, lte } from "drizzle-orm";

import { sentAtOnce } from "../company/standing-permissions";
import type { RoutineResult, RoutineRun, RunDecision } from "../schemas/routines";

/** How each routine that keeps its results out of its Bot's turns shows them, by Bot and routine. */
export type StoredResults = ReadonlyMap<string, "card" | "list">;

const key = (botId: string, routineId: string) => `${botId}\n${routineId}`;

/** Every stored choice; the table holds a row only for a routine shown in the list alone. */
export async function readResults(db: Database): Promise<StoredResults> {
  const rows = await db.select().from(routineSetting);
  return new Map(rows.map((row) => [key(row.botId, row.routineId), row.result]));
}

/**
 * A routine's result mode: `review` when Hermes hands each result to the Bot (its delivery names
 * the Bot Chat), else what was stored for it, a card by default.
 */
export function resultOf(
  stored: StoredResults,
  routine: { botId: string; id: string; delivery: { chat: boolean } },
): RoutineResult {
  if (routine.delivery.chat) return "review";
  return stored.get(key(routine.botId, routine.id)) ?? "card";
}

/** Keeps a routine's result mode; only `list` needs a row, Hermes's delivery says the rest. */
export async function saveResult(
  db: Database,
  botId: string,
  routineId: string,
  result: RoutineResult,
): Promise<void> {
  if (result === "list") {
    await db
      .insert(routineSetting)
      .values({ botId, routineId, result })
      .onConflictDoUpdate({
        target: [routineSetting.botId, routineSetting.routineId],
        set: { result },
      });
    return;
  }
  await db
    .delete(routineSetting)
    .where(and(eq(routineSetting.botId, botId), eq(routineSetting.routineId, routineId)));
}

/** Drops a deleted routine's choice. */
export async function forgetResult(db: Database, botId: string, routineId: string): Promise<void> {
  await saveResult(db, botId, routineId, "card");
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
