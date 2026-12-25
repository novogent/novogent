import type { Database } from "@novogent/db";
import { backupReply } from "@novogent/db/schema/backup-replies";
import { and, eq, inArray } from "drizzle-orm";

import type { ChatEvent, HistoryItem } from "../schemas/chat";
import { onReplies } from "./reply-rows";

/**
 * Keeps which backup model wrote a reply, from the end of its turn: Hermes stores no model with a
 * message. Every stream that follows the chat may tell of the same end, and the first one counts.
 */
export async function keepBackupReply(
  db: Database,
  { botId, topic }: { botId: string; topic: string | null },
  event: ChatEvent,
): Promise<void> {
  if (event.type !== "turn.end" || !event.backup || event.assistantRowId === undefined) return;
  const { model, usual, reason } = event.backup;
  await db
    .insert(backupReply)
    .values({ botId, topic, rowId: event.assistantRowId, model, usual, reason: reason ?? null })
    .onConflictDoNothing();
}

/** Names the backup model on the replies of a history page that one wrote. */
export const attachBackups = (
  db: Pick<Database, "select">,
  botId: string,
  items: readonly HistoryItem[],
): Promise<HistoryItem[]> =>
  onReplies(
    items,
    (rowIds) =>
      db
        .select()
        .from(backupReply)
        .where(and(eq(backupReply.botId, botId), inArray(backupReply.rowId, rowIds))),
    ({ model, usual, reason }) => ({ backup: { model, usual, ...(reason ? { reason } : {}) } }),
  );
