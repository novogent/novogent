import { randomBytes } from "node:crypto";

import { desc, eq } from "drizzle-orm";

import type { Database } from "./index";
import { auditEntry } from "./schema/company";

// The one writer of the company's audit log. Accounts and access are written by packages/auth and
// everything else by packages/api, so the log's owner sits below both.

/** Who made a company-layer change: a person (user id), a Bot (company ID) or the server. */
export type Actor = { kind: "person" | "bot"; id: string } | { kind: "system"; id: null };

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

const newId = () => randomBytes(12).toString("base64url");

/**
 * The moment of a new audit entry: now, or just after the latest entry of any record, so no two
 * entries share a moment and the change log reads newest first even for changes in the same ms.
 */
export async function entryMoment(tx: Pick<Database, "select">, now = Date.now()): Promise<Date> {
  const [latest] = await tx
    .select({ at: auditEntry.at })
    .from(auditEntry)
    .orderBy(desc(auditEntry.at))
    .limit(1);
  return new Date(Math.max(now, (latest?.at.getTime() ?? 0) + 1));
}

/**
 * Writes the audit entry of one company-layer change inside the caller's transaction, and marks the
 * entry it undoes. Returns the new entry's id.
 */
export async function recordChange(
  tx: Pick<Database, "insert" | "update">,
  change: {
    actor: Actor;
    at: Date;
    subject: string;
    subjectId: string;
    before: unknown;
    after: unknown;
    undoes: string | null;
    /** The entry of a change this one is a part of (a team's hand-over). */
    partOf?: string | null;
  },
): Promise<string> {
  const entry = newId();
  await tx.insert(auditEntry).values({
    id: entry,
    at: change.at,
    actorKind: change.actor.kind,
    actorId: change.actor.id,
    subject: change.subject,
    subjectId: change.subjectId,
    before: change.before,
    after: change.after,
    undoes: change.undoes,
    partOf: change.partOf ?? null,
  });
  if (change.undoes)
    await tx.update(auditEntry).set({ undoneBy: entry }).where(eq(auditEntry.id, change.undoes));
  return entry;
}
