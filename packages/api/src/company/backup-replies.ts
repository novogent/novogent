import type { Database } from "@novogent/db";
import { backupReply } from "@novogent/db/schema/backup-replies";
import { and, eq, inArray } from "drizzle-orm";

import type { ChatEvent, HistoryItem } from "../schemas/chat";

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
export async function attachBackups(
  db: Pick<Database, "select">,
  botId: string,
  items: readonly HistoryItem[],
): Promise<HistoryItem[]> {
  const replies = items.flatMap((item) =>
    item.kind === "message" && item.role === "assistant" && item.rowId !== null ? [item.rowId] : [],
  );
  if (replies.length === 0) return [...items];
  const rows = await db
    .select()
    .from(backupReply)
    .where(and(eq(backupReply.botId, botId), inArray(backupReply.rowId, replies)));
  if (rows.length === 0) return [...items];
  const byRow = new Map(rows.map((row) => [row.rowId, row]));
  return items.map((item) => {
    const row =
      item.kind === "message" && item.role === "assistant" && item.rowId !== null
        ? byRow.get(item.rowId)
        : undefined;
    if (!row) return item;
    const { model, usual, reason } = row;
    return { ...item, backup: { model, usual, ...(reason ? { reason } : {}) } };
  });
}
