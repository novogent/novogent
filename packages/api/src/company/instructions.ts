import type { Database } from "@novogent/db";
import { auditEntry } from "@novogent/db/schema/company";
import { profiles, type HermesHub } from "@novogent/hermes";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";

import { EntryNotFound, NotUndoable } from "./audit";
import { entryMoment, recordChange, type Actor } from "./policy";

/** The audit subject of a change to a Bot's instructions (its SOUL.md); the record id is the Bot. */
export const INSTRUCTIONS = "instructions";

const valuesSchema = z.object({ soul: z.string() });

/**
 * Records that `botId`'s instructions went from `before` to `after`, with both texts, so the
 * change log can put the earlier ones back. Hermes holds the instructions; this is their history.
 */
export async function recordInstructions(
  db: Database,
  actor: Actor,
  botId: string,
  texts: { before: string; after: string },
  undoes: string | null = null,
): Promise<void> {
  if (texts.before === texts.after) return;
  await db.transaction(
    async (tx) => {
      await recordChange(tx, {
        actor,
        at: await entryMoment(tx),
        subject: INSTRUCTIONS,
        subjectId: botId,
        before: { soul: texts.before },
        after: { soul: texts.after },
        undoes,
      });
    },
    { behavior: "immediate" },
  );
}

/**
 * Writes a Bot's instructions and records the change. Hermes is written first: a refused write
 * leaves no record of a change that did not happen. Returns whether anything changed.
 */
export async function changeInstructions(
  db: Database,
  hub: HermesHub,
  actor: Actor,
  botId: string,
  soul: string,
  undoes: string | null = null,
): Promise<boolean> {
  const before = (await profiles.describeProfile(hub, botId)).soul;
  if (before === soul) return false;
  await profiles.configureProfile(hub, botId, { soul }).catch(async (error: unknown) => {
    // The write can land and the prompt refresh after it fail; a change that landed is recorded.
    if ((await profiles.describeProfile(hub, botId)).soul !== soul) throw error;
  });
  await recordInstructions(db, actor, botId, { before, after: soul }, undoes);
  return true;
}

/**
 * The instructions a change replaced, when `id` is an instructions entry: what its undo writes.
 * Null for an entry of another subject; only a Bot's latest instructions change can be undone.
 */
export async function replacedInstructions(
  db: Pick<Database, "select">,
  id: string,
): Promise<{ botId: string; soul: string } | null> {
  const [entry] = await db.select().from(auditEntry).where(eq(auditEntry.id, id)).limit(1);
  if (!entry) throw new EntryNotFound(id);
  if (entry.subject !== INSTRUCTIONS) return null;
  const [latest] = await db
    .select({ id: auditEntry.id })
    .from(auditEntry)
    .where(and(eq(auditEntry.subject, INSTRUCTIONS), eq(auditEntry.subjectId, entry.subjectId)))
    .orderBy(desc(auditEntry.at), desc(sql`${auditEntry}.rowid`))
    .limit(1);
  const before = valuesSchema.safeParse(entry.before);
  if (latest?.id !== entry.id || !before.success) throw new NotUndoable(id);
  return { botId: entry.subjectId, soul: before.data.soul };
}
