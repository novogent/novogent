import { openOwner } from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";
import { invitation } from "@novogent/db/schema/invitations";
import { templateShare } from "@novogent/db/schema/templates";
import { and, eq, isNull, ne } from "drizzle-orm";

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

/** Ends the links the person gave out: open invitations and shared Bots. */
export async function endGivenOutIn(tx: Tx, userId: string, at: Date): Promise<void> {
  await tx
    .update(invitation)
    .set({ revokedAt: at })
    .where(
      and(
        eq(invitation.createdBy, userId),
        isNull(invitation.usedAt),
        isNull(invitation.revokedAt),
      ),
    );
  await tx
    .update(templateShare)
    .set({ stoppedAt: at })
    .where(and(eq(templateShare.sharedBy, userId), isNull(templateShare.stoppedAt)));
}

/**
 * Makes `userId` an owner (a superadmin) or a member again, with the audit entry, inside the
 * caller's transaction. The installation always keeps one owner. The links only an owner gives out,
 * open invitations and shared Bots, end with it; making the person an owner again opens none.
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
    const [other] = await tx
      .select({ id: user.id })
      .from(user)
      .where(and(openOwner, ne(user.id, userId)))
      .limit(1);
    if (!other) throw new LastOwner(userId);
  }
  await tx
    .update(user)
    .set({ superadmin: owner ? true : null })
    .where(eq(user.id, userId));
  if (!owner) await endGivenOutIn(tx, userId, new Date(now));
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
