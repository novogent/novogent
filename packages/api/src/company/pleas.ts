import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { missedRun } from "@novogent/db/schema/missed-runs";
import { workPlea } from "@novogent/db/schema/work-pleas";
import { and, asc, eq, lt, notInArray } from "drizzle-orm";

import type { WorkPlea } from "../schemas/pleas";

// What a stop leaves for a person: who asked the owners to let a Bot work again, and the routines
// whose time passed meanwhile. `BudgetDesk` says when each begins and ends.

/** The key of the workspace's pause, which holds every Bot. */
export const EVERY_BOT = "company";
/** A run nobody wanted for this long is let go of. */
const MISSED_KEPT_MS = 7 * 24 * 3_600_000;

/** A routine as the stop found it. */
export interface MissedRun {
  id: string;
  name: string;
  dueAt: number;
}

/** Adds the person to who asked about `key`; true for the first one, whom the owners hear of. */
export function askOwners(db: Database, key: string, userId: string, now: number) {
  return db.transaction(
    async (tx) => {
      const [asked] = await tx.select().from(workPlea).where(eq(workPlea.botId, key)).limit(1);
      await tx
        .insert(workPlea)
        .values({ botId: key, userId, at: new Date(now) })
        .onConflictDoNothing();
      return !asked;
    },
    { behavior: "immediate" },
  );
}

/** One item for each Bot, and one for the workspace, with everybody who asked, the first first. */
export async function openPleas(db: Database): Promise<WorkPlea[]> {
  const rows = await db
    .select({ key: workPlea.botId, id: user.id, name: user.name, at: workPlea.at })
    .from(workPlea)
    .innerJoin(user, eq(user.id, workPlea.userId))
    .orderBy(asc(workPlea.at));
  const pleas = new Map<string, WorkPlea>();
  for (const { key, id, name, at } of rows) {
    const plea = pleas.get(key) ?? {
      botId: key === EVERY_BOT ? null : key,
      since: at.getTime(),
      people: [],
    };
    plea.people.push({ id, name });
    pleas.set(key, plea);
  }
  return [...pleas.values()];
}

/** Lets go of what was asked about Bots that may work again; true when something went. */
export async function closePleas(db: Database, held: ReadonlySet<string>): Promise<boolean> {
  const gone = await db
    .delete(workPlea)
    .where(held.size > 0 ? notInArray(workPlea.botId, [...held]) : undefined)
    .returning({ botId: workPlea.botId });
  return gone.length > 0;
}

/** Keeps what the Bot missed; a routine already listed keeps the first time that passed. */
export async function keepMissed(
  db: Database,
  botId: string,
  runs: readonly MissedRun[],
  now: number,
): Promise<void> {
  if (runs.length === 0) return;
  await db
    .insert(missedRun)
    .values(
      runs.map(({ id, name, dueAt }) => ({
        botId,
        routineId: id,
        name,
        dueAt: new Date(dueAt),
        at: new Date(now),
      })),
    )
    .onConflictDoNothing();
}

export async function missedRuns(db: Database, now: number) {
  await db.delete(missedRun).where(lt(missedRun.at, new Date(now - MISSED_KEPT_MS)));
  return db.select().from(missedRun).orderBy(asc(missedRun.dueAt));
}

/** Takes one of the Bot's missed routines off the list, or all of them. */
export async function leaveMissed(db: Database, botId: string, routineId?: string) {
  const gone = await db
    .delete(missedRun)
    .where(
      and(
        eq(missedRun.botId, botId),
        routineId === undefined ? undefined : eq(missedRun.routineId, routineId),
      ),
    )
    .returning({ id: missedRun.routineId });
  return gone.length > 0;
}
