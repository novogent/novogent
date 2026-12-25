import type { Database } from "@novogent/db";
import { routineRhythm } from "@novogent/db/schema/routines";
import { connectionState, repair, routineWatch, workHold } from "@novogent/db/schema/waiting";
import { and, eq } from "drizzle-orm";

import type { RoutineWait } from "../schemas/repairs";
import { rhythmAt } from "./rhythm";

export type HoldRow = typeof workHold.$inferSelect;
export type RepairRow = typeof repair.$inferSelect;

/** A piece of work by its Bot, its kind and its id there. */
export const holdAt = ({ botId, kind, workId }: Pick<HoldRow, "botId" | "kind" | "workId">) =>
  and(eq(workHold.botId, botId), eq(workHold.kind, kind), eq(workHold.workId, workId));

/** Every routine Novogent holds back, with why, by `<bot>\n<routine>`. */
export async function routineWaits(
  db: Pick<Database, "select">,
): Promise<Map<string, RoutineWait>> {
  const rows = await db
    .select({ hold: workHold, name: repair.name })
    .from(workHold)
    .leftJoin(repair, eq(repair.id, workHold.repairId))
    .where(and(eq(workHold.kind, "routine"), eq(workHold.state, "held")));
  return new Map(
    rows.map(({ hold, name }) => [
      `${hold.botId}\n${hold.workId}`,
      {
        cause: hold.cause,
        name: name ?? "",
        since: hold.at.getTime(),
        until: hold.until?.getTime() ?? null,
        dueAt: hold.dueAt?.getTime() ?? null,
        skip: hold.skip,
        times: hold.times,
        reason: hold.reason,
      },
    ]),
  );
}

/** Drops what is kept of a deleted routine. */
export async function forgetWaits(db: Database, botId: string, routineId: string): Promise<void> {
  await db.delete(workHold).where(holdAt({ botId, kind: "routine", workId: routineId }));
  await db
    .delete(routineWatch)
    .where(and(eq(routineWatch.botId, botId), eq(routineWatch.routineId, routineId)));
  await db.delete(routineRhythm).where(rhythmAt({ botId, id: routineId }));
}

/** Whether the routine stands still until a person does something, so it shows as paused. */
export const standsStill = ({ cause, until }: Pick<RoutineWait, "cause" | "until">): boolean =>
  cause === "failures" || (cause === "unread" && until === null);

/** A person's sign-in of this Bot's connection went through: who did it is asked the next time. */
export async function noteConnected(
  db: Database,
  { botId, name, userId }: { botId: string; name: string; userId: string },
): Promise<void> {
  const now = { state: "ok" as const, since: new Date(), connectedBy: userId };
  await db
    .insert(connectionState)
    .values({ botId, name, ...now })
    .onConflictDoUpdate({ target: [connectionState.botId, connectionState.name], set: now });
}

/** How each of a Bot's connections stood at the last look, for those that need something. */
export async function connectionsOut(
  db: Pick<Database, "select">,
  botId: string,
): Promise<Map<string, "signin" | "down">> {
  const rows = await db.select().from(connectionState).where(eq(connectionState.botId, botId));
  return new Map(
    rows.flatMap(({ name, state }) =>
      state === "ok" ? [] : [[name, state === "signIn" ? ("signin" as const) : state] as const],
    ),
  );
}
