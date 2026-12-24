import { openOwner } from "@novogent/auth/people";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { session, user } from "@novogent/db/schema/auth";
import { and, eq, ne } from "drizzle-orm";

import type { AccountValues } from "../schemas/people";
import { endGivenOutIn, LastOwner, OwnerNotFound } from "./owner";

// Closing a person's account (ADR-023). Nothing of theirs is deleted, so the change log's undo or an
// owner opens it again with the Bots and conversations it had.

/** The audit subject of an account closed or opened again. */
export const ACCOUNT = "account";

/** The account is open, or closed, already. */
export class AccountUnchanged extends Error {
  override name = "AccountUnchanged";
}

/**
 * Closes `userId`'s account or opens it again, with the audit entry, inside the caller's
 * transaction. Closing ends every sign-in and the links the person gave out; the last owner's
 * account stays open.
 */
export async function writeAccountOpenIn(
  tx: Tx,
  actor: Actor,
  userId: string,
  open: boolean,
  { undoes = null, now = Date.now() }: { undoes?: string | null; now?: number } = {},
): Promise<string> {
  const [person] = await tx.select().from(user).where(eq(user.id, userId)).limit(1);
  if (!person) throw new OwnerNotFound(userId);
  const was = person.closedAt === null;
  if (was === open) throw new AccountUnchanged(userId);
  const at = await entryMoment(tx, now);
  if (!open) {
    if (person.superadmin === true) {
      const [other] = await tx
        .select({ id: user.id })
        .from(user)
        .where(and(openOwner, ne(user.id, userId)))
        .limit(1);
      if (!other) throw new LastOwner(userId);
    }
    await tx.delete(session).where(eq(session.userId, userId));
    await endGivenOutIn(tx, userId, at);
  }
  await tx
    .update(user)
    .set({ closedAt: open ? null : at })
    .where(eq(user.id, userId));
  return recordChange(tx, {
    actor,
    at,
    subject: ACCOUNT,
    subjectId: userId,
    before: { open: was } satisfies AccountValues,
    after: { open } satisfies AccountValues,
    undoes,
  });
}
