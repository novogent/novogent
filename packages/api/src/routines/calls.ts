import type { Database } from "@novogent/db";
import { routineCall } from "@novogent/db/schema/routine-calls";
import { routineHookSecret } from "@novogent/db/schema/routines";
import { and, count, desc, eq, gt, inArray, not, or, sql } from "drizzle-orm";

import type { CallFate } from "../company/hook-actions";
import type { RoutineCall } from "../schemas/routines";

// Why a call started a routine or started nothing, for the routine's page. What the call held is
// never kept, and what a caller without the secret sent leaves only that it was refused.

/** The calls a routine's page can show. */
export const CALLS_KEPT = 50;
const HOUR_MS = 60 * 60_000;

interface RoutineRef {
  botId: string;
  routineId: string;
}

const of = ({ botId, routineId }: RoutineRef) =>
  and(eq(routineCall.botId, botId), eq(routineCall.routineId, routineId));
const startedLately = (now: number) =>
  and(eq(routineCall.outcome, "started"), gt(routineCall.at, new Date(now - HOUR_MS)));

/** Calls on their way to Hermes, by routine: they count before anybody knows what they start. */
const underWay = new WeakMap<Database, Map<string, Set<Promise<unknown>>>>();
/** Calls of one routine that may wait for those before them. */
const WAITING_MAX = 200;

/**
 * Runs `deliver` with the runs this routine's calls started within the last hour, and keeps what
 * became of the call. `fate` finds that in the answer; null keeps nothing. A call that is over the
 * limit by those under way alone waits for them, because those may start nothing: a stranger's
 * unsigned calls would otherwise use up the hour of the real ones.
 */
export async function countedCall<T>(
  db: Database,
  routine: RoutineRef,
  trial: boolean,
  deliver: (recent: number) => Promise<T>,
  fate: (answer: T) => CallFate | null,
): Promise<T> {
  const key = `${routine.botId}/${routine.routineId}`;
  const flying = underWay.get(db) ?? new Map<string, Set<Promise<unknown>>>();
  underWay.set(db, flying);
  const calls = flying.get(key) ?? new Set();
  flying.set(key, calls);
  const before = [...calls];
  const started = async () => {
    const [row] = await db
      .select({ n: count() })
      .from(routineCall)
      .where(and(of(routine), startedLately(Date.now())));
    return row?.n ?? 0;
  };
  const run = async () => {
    let answer = await deliver((await started()) + before.length);
    if (fate(answer)?.outcome === "limited" && before.length > 0 && before.length < WAITING_MAX) {
      await Promise.allSettled(before);
      answer = await deliver(await started());
    }
    const found = fate(answer);
    // The call was answered already; a list that misses it must not have the service send it again.
    if (found) await recordCall(db, routine, trial, found).catch(() => undefined);
    return answer;
  };
  const call = run();
  calls.add(call);
  try {
    return await call;
  } finally {
    calls.delete(call);
    if (calls.size === 0) flying.delete(key);
  }
}

/** Whether the routine ever got a webhook here, so a call to a made-up address leaves no row. */
export async function hasWebhook(db: Database, { botId, routineId }: RoutineRef): Promise<boolean> {
  const [row] = await db
    .select({ botId: routineHookSecret.botId })
    .from(routineHookSecret)
    .where(and(eq(routineHookSecret.botId, botId), eq(routineHookSecret.routineId, routineId)));
  return row !== undefined;
}

export async function recordCall(
  db: Database,
  routine: RoutineRef,
  trial: boolean,
  { event, outcome, reason, rule }: CallFate,
  now = Date.now(),
): Promise<void> {
  await db.transaction(
    async (tx) => {
      const [last] = await tx
        .select()
        .from(routineCall)
        .where(of(routine))
        .orderBy(desc(routineCall.id))
        .limit(1);
      const again =
        last !== undefined &&
        outcome !== "started" &&
        outcome !== "joined" &&
        last.outcome === outcome &&
        last.event === event &&
        last.reason === reason &&
        last.trial === trial &&
        JSON.stringify(last.rule) === JSON.stringify(rule);
      if (again)
        await tx
          .update(routineCall)
          .set({ times: sql`${routineCall.times} + 1`, at: new Date(now) })
          .where(eq(routineCall.id, last.id));
      else
        await tx
          .insert(routineCall)
          .values({ ...routine, event, outcome, reason, rule, trial, at: new Date(now) });
      const newest = tx
        .select({ id: routineCall.id })
        .from(routineCall)
        .where(of(routine))
        .orderBy(desc(routineCall.id))
        .limit(CALLS_KEPT);
      // The runs of the last hour stay for the hourly limit, however many calls came after them.
      await tx
        .delete(routineCall)
        .where(
          and(of(routine), not(or(inArray(routineCall.id, newest), startedLately(now)) ?? sql`1`)),
        );
    },
    { behavior: "immediate" },
  );
}

/** The routine's newest calls, the newest first. */
export async function listCalls(db: Database, routine: RoutineRef): Promise<RoutineCall[]> {
  const rows = await db
    .select()
    .from(routineCall)
    .where(of(routine))
    .orderBy(desc(routineCall.id))
    .limit(CALLS_KEPT);
  return rows.map(({ id, at, event, outcome, reason, rule, trial, times }) => ({
    id: String(id),
    at: at.getTime(),
    event,
    outcome,
    reason,
    rule,
    trial,
    times,
  }));
}

export async function forgetCalls(db: Database, routine: RoutineRef): Promise<void> {
  await db.delete(routineCall).where(of(routine));
}
