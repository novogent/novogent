import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** A part a Bot worked without, and why it did not answer. */
export interface MissingPart {
  kind: "connection" | "memory";
  /** The connection's name in the Bot's settings; the memory has none. */
  name: string | null;
  why: "failed" | "slow" | "signIn";
}

/**
 * A reply a Bot wrote while a connection or its memory did not answer: the stored row of the reply
 * and what was missing. Hermes marks nothing on the message, so without this row a chat read again
 * could not say it.
 */
export const replyWithout = sqliteTable(
  "reply_without",
  {
    botId: text("bot_id").notNull(),
    /** The topic the reply is in; null for the Bot Chat. */
    topic: text("topic"),
    /** The reply's row in the Bot's own Hermes history. */
    rowId: integer("row_id").notNull(),
    parts: text("parts", { mode: "json" }).$type<MissingPart[]>().notNull(),
    at: integer("at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.rowId] }),
    index("reply_without_chat_idx").on(table.botId, table.topic),
  ],
);
