import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { workKind } from "@novogent/db/schema/work-plans";
import { eq } from "drizzle-orm";

import type { KindValues } from "../schemas/kind-values";

type KindRow = typeof workKind.$inferSelect;

export const kindValuesOf = (row: KindRow): KindValues => ({
  title: row.title,
  projectId: row.projectId,
  steps: row.steps,
  archived: row.archivedAt !== null,
});

/** Writes a kind of work and its audit entry inside the caller's transaction. */
export async function writeKindIn(
  tx: Tx,
  actor: Actor,
  id: string,
  next: KindValues,
  { undoes = null }: { undoes?: string | null } = {},
): Promise<void> {
  const [row] = await tx.select().from(workKind).where(eq(workKind.id, id)).limit(1);
  const before = row ? kindValuesOf(row) : null;
  if (JSON.stringify(before) === JSON.stringify(next)) return;
  const at = await entryMoment(tx);
  const values = {
    title: next.title,
    projectId: next.projectId,
    steps: next.steps,
    archivedAt: next.archived ? (row?.archivedAt ?? at) : null,
    updatedAt: at,
  };
  if (row) await tx.update(workKind).set(values).where(eq(workKind.id, id));
  else await tx.insert(workKind).values({ id, ...values, createdAt: at });
  await recordChange(tx, {
    actor,
    at,
    subject: "workKind",
    subjectId: id,
    before,
    after: next,
    undoes,
  });
}
