import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { personPermission } from "@novogent/db/schema/access";
import { user } from "@novogent/db/schema/auth";
import { and, eq, isNull } from "drizzle-orm";

import { AccessConflict, AccessTargetNotFound } from "./bot-access";

// What a person may do in the company beside their Bots, and whether their account is open
// (ADR-029, ADR-023). An owner has every permission without a row.

/** Make Bots, browse the working folder, read and change the budget, invite people. */
export const PERMISSIONS = ["makeBots", "files", "budget", "invite"] as const;
export type Permission = (typeof PERMISSIONS)[number];
export type Permissions = Readonly<Record<Permission, boolean>>;

export const NO_PERMISSIONS: Permissions = {
  makeBots: false,
  files: false,
  budget: false,
  invite: false,
};
export const ALL_PERMISSIONS: Permissions = {
  makeBots: true,
  files: true,
  budget: true,
  invite: true,
};

export const samePermissions = (a: Permissions, b: Permissions): boolean =>
  PERMISSIONS.every((each) => a[each] === b[each]);

/** The audit subject of a change to one person's permissions. */
export const PERSON_PERMISSIONS = "permissions";

type Reader = Pick<Database, "select">;

/** An account that is open; every read of who may do or hear something asks for it. */
export const openAccount = isNull(user.closedAt);
/** An open account of an owner. */
export const openOwner = and(eq(user.superadmin, true), openAccount);

const given = ({
  makeBots,
  files,
  budget,
  invite,
}: typeof personPermission.$inferSelect): Permissions => ({ makeBots, files, budget, invite });

/** What the person was given by name, by account. */
export async function readPermissions(db: Reader): Promise<Map<string, Permissions>> {
  const rows = await db.select().from(personPermission);
  return new Map(rows.map((row) => [row.userId, given(row)]));
}

export async function permissionsOf(db: Reader, userId: string): Promise<Permissions> {
  const [row] = await db
    .select()
    .from(personPermission)
    .where(eq(personPermission.userId, userId))
    .limit(1);
  return row ? given(row) : NO_PERMISSIONS;
}

/**
 * Writes a person's permissions and the audit entry, inside the caller's transaction. `expected` is
 * what the caller saw. Returns the entry's id, or null when nothing changed.
 */
export async function writePermissionsIn(
  tx: Tx,
  actor: Actor,
  userId: string,
  next: Permissions,
  {
    expected,
    undoes = null,
    now = Date.now(),
  }: { expected?: Permissions; undoes?: string | null; now?: number } = {},
): Promise<string | null> {
  const [person] = await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).limit(1);
  if (!person) throw new AccessTargetNotFound();
  const before = await permissionsOf(tx, userId);
  if (expected && !samePermissions(expected, before)) throw new AccessConflict();
  if (samePermissions(before, next)) return null;
  const at = await entryMoment(tx, now);
  await tx
    .insert(personPermission)
    .values({ userId, ...next, updatedAt: at })
    .onConflictDoUpdate({ target: personPermission.userId, set: { ...next, updatedAt: at } });
  return recordChange(tx, {
    actor,
    at,
    subject: PERSON_PERMISSIONS,
    subjectId: userId,
    before,
    after: next,
    undoes,
  });
}
