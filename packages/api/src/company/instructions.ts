import { profileName } from "./identity";
import type { Database } from "@novogent/db";
import { auditEntry } from "@novogent/db/schema/company";
import { answerStyles, profiles, type HermesHub } from "@novogent/hermes";
import { and, desc, eq, sql } from "drizzle-orm";

import { answerStyleOf, storedAnswerStyle } from "../answer-style";
import { EntryNotFound, NotUndoable } from "./audit";
import { entryMoment, recordChange, type Actor } from "./policy";
import { toldDifference, toldParts, toldSchema, type Told } from "./told";

/** The audit subject of a change to what a Bot is told; the record id is the Bot. */
export const INSTRUCTIONS = "instructions";

/** Both parts of what a Bot is told, as Hermes holds them. */
export async function readTold(hub: HermesHub, botId: string): Promise<Required<Told>> {
  const [{ soul }, style] = await Promise.all([
    profiles.describeProfile(hub, profileName(hub, botId)),
    answerStyles.readAnswerStyle(hub.api, profileName(hub, botId)),
  ]);
  return { soul, answerStyle: answerStyleOf(style) };
}

/**
 * Records what changed between `before` and `after` in what `botId` is told, with both texts, so
 * the change log can put the earlier ones back. Hermes holds them; this is their history.
 */
export async function recordInstructions(
  db: Database,
  actor: Actor,
  botId: string,
  told: { before: Told; after: Told },
  undoes: string | null = null,
): Promise<void> {
  const change = toldDifference(told.before, told.after);
  if (!change) return;
  await db.transaction(
    async (tx) => {
      await recordChange(tx, {
        actor,
        at: await entryMoment(tx),
        subject: INSTRUCTIONS,
        subjectId: botId,
        before: change.before,
        after: change.after,
        undoes,
      });
    },
    { behavior: "immediate" },
  );
}

/**
 * Writes the parts of what a Bot is told that differ and records the change. Hermes is written
 * first: a refused write leaves no record of a change that did not happen. Returns whether anything
 * changed.
 */
export async function changeInstructions(
  db: Database,
  hub: HermesHub,
  actor: Actor,
  botId: string,
  wanted: Told,
  undoes: string | null = null,
): Promise<boolean> {
  const change = toldDifference(await readTold(hub, botId), wanted);
  if (!change) return false;
  const { soul, answerStyle } = change.after;
  await profiles
    .configureProfile(hub, profileName(hub, botId), {
      ...(soul !== undefined ? { soul } : {}),
      ...(answerStyle ? { answerStyle: storedAnswerStyle(answerStyle) } : {}),
    })
    .catch(async (error: unknown) => {
      // The write can land and the prompt refresh after it fail; a change that landed is recorded.
      if (toldDifference(await readTold(hub, botId), change.after)) throw error;
    });
  await recordInstructions(db, actor, botId, change, undoes);
  return true;
}

/**
 * What a change replaced, when `id` is an instructions entry: what its undo writes. Null for an
 * entry of another subject; only a Bot's latest instructions change can be undone.
 */
export async function replacedInstructions(
  db: Pick<Database, "select">,
  id: string,
): Promise<{ botId: string; told: Told } | null> {
  const [entry] = await db.select().from(auditEntry).where(eq(auditEntry.id, id)).limit(1);
  if (!entry) throw new EntryNotFound(id);
  if (entry.subject !== INSTRUCTIONS) return null;
  const [latest] = await db
    .select({ id: auditEntry.id })
    .from(auditEntry)
    .where(and(eq(auditEntry.subject, INSTRUCTIONS), eq(auditEntry.subjectId, entry.subjectId)))
    .orderBy(desc(auditEntry.at), desc(sql`${auditEntry}.rowid`))
    .limit(1);
  const before = toldSchema.safeParse(entry.before);
  if (latest?.id !== entry.id || !before.success || toldParts(entry.before).length === 0) {
    throw new NotUndoable(id);
  }
  return { botId: entry.subjectId, told: before.data };
}
