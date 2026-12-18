import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * A person put a Bot's files back as a file snapshot of Hermes held them, from one of the Bot's
 * chats; the chat shows the record to everyone who opens it. Hermes keeps the snapshots and no
 * record of a restore, so this is Novogent's own. `file` is the one file restored, null for every
 * file the Bot changed.
 */
export const fileRestore = sqliteTable(
  "file_restore",
  {
    id: text("id").primaryKey(),
    botId: text("bot_id").notNull(),
    /** The topic it was restored from; null for the Bot Chat. */
    topic: text("topic"),
    /** Hermes's hash of the snapshot. */
    checkpoint: text("checkpoint").notNull(),
    /** When Hermes took the snapshot. */
    checkpointAt: integer("checkpoint_at", { mode: "timestamp_ms" }).notNull(),
    file: text("file"),
    restoredBy: text("restored_by").references(() => user.id, { onDelete: "set null" }),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("file_restore_chat_idx").on(table.botId, table.topic, table.at)],
);
