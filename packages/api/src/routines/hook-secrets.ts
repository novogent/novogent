import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { routineHookSecret } from "@novogent/db/schema/routines";
import { and, asc, eq, sql } from "drizzle-orm";

interface RoutineRef {
  botId: string;
  routineId: string;
}

/** Keeps that `userId` chose or was shown the secret of this routine's webhook. */
export async function recordHookSecret(
  db: Database,
  { botId, routineId }: RoutineRef,
  userId: string,
): Promise<void> {
  await db
    .insert(routineHookSecret)
    .values({ botId, routineId, knownBy: userId })
    .onConflictDoUpdate({
      target: [routineHookSecret.botId, routineHookSecret.routineId],
      set: { knownBy: userId },
    });
}

export async function forgetHookSecret(
  db: Database,
  { botId, routineId }: RoutineRef,
): Promise<void> {
  await db
    .delete(routineHookSecret)
    .where(and(eq(routineHookSecret.botId, botId), eq(routineHookSecret.routineId, routineId)));
}

/**
 * The routines somebody who is no owner can still start from outside, because they know the
 * webhook's secret, however they stopped being an owner, a closed account included.
 */
export function hookSecretsLeft(db: Database): Promise<RoutineRef[]> {
  return db
    .select({ botId: routineHookSecret.botId, routineId: routineHookSecret.routineId })
    .from(routineHookSecret)
    .innerJoin(user, eq(user.id, routineHookSecret.knownBy))
    .where(sql`${user.superadmin} is not true or ${user.closedAt} is not null`)
    .orderBy(asc(routineHookSecret.botId), asc(routineHookSecret.routineId));
}
