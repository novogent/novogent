import { user } from "@novogent/db/schema/auth";
import { eq } from "drizzle-orm";

import type { OwnerValues } from "../schemas/company";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";

// The installation's owners (ADR-023): the accounts that are superadmins. An owner makes another
// person an owner or a member again; the change log's undo puts either back.

/** The person the change names has no account here. */
export class OwnerNotFound extends Error {
  override name = "OwnerNotFound";
}

/** The person is an owner, or a member, already. */
export class OwnerUnchanged extends Error {
  override name = "OwnerUnchanged";
}

/** The change would leave the installation with no owner. */
export class LastOwner extends Error {
  override name = "LastOwner";
}

/**
 * Makes `userId` an owner (a superadmin) or a member again, with the audit entry, inside the
 * caller's transaction. The installation always keeps one owner.
 */
export async function writeOwnerIn(
  tx: Tx,
  actor: Actor,
  userId: string,
  owner: boolean,
  { undoes = null, now = Date.now() }: { undoes?: string | null; now?: number } = {},
): Promise<string> {
  const [person] = await tx
    .select({ id: user.id, superadmin: user.superadmin })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1);
  if (!person) throw new OwnerNotFound(userId);
  const was = person.superadmin === true;
  if (was === owner) throw new OwnerUnchanged(userId);
  if (!owner) {
    const owners = await tx.select({ id: user.id }).from(user).where(eq(user.superadmin, true));
    if (owners.length <= 1) throw new LastOwner(userId);
  }
  await tx
    .update(user)
    .set({ superadmin: owner ? true : null })
    .where(eq(user.id, userId));
  return recordChange(tx, {
    actor,
    at: await entryMoment(tx, now),
    subject: "owner",
    subjectId: userId,
    before: { owner: was } satisfies OwnerValues,
    after: { owner } satisfies OwnerValues,
    undoes,
  });
}
