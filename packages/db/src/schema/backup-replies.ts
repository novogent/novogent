import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * A reply a backup model wrote because the Bot's own did not answer: the stored row of the reply,
 * both models as Hermes names them, and the cause where Novogent has words for it. Hermes keeps no
 * model with a message, so without this row a chat read again could not say it.
 */
export const backupReply = sqliteTable(
  "backup_reply",
  {
    botId: text("bot_id").notNull(),
    /** The topic the reply is in; null for the Bot Chat. */
    topic: text("topic"),
    /** The reply's row in the Bot's own Hermes history. */
    rowId: integer("row_id").notNull(),
    model: text("model").notNull(),
    usual: text("usual").notNull(),
    reason: text("reason", { enum: ["limit", "signIn"] }),
    at: integer("at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.rowId] }),
    index("backup_reply_chat_idx").on(table.botId, table.topic),
  ],
);
