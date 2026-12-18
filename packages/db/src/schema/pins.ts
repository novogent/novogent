import { sql } from "drizzle-orm";
import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * A message pinned in a Bot's chat, shown to everyone at the company in that chat's list of pinned
 * messages. `rowId` is the message's row in Hermes's session store, unique across the Bot's chats;
 * `text` is a copy taken when it was pinned, so the list reads without the transcript. Unpinning
 * deletes the row, and a pin is itself the undo of an unpin.
 */
export const chatPin = sqliteTable(
  "chat_pin",
  {
    botId: text("bot_id").notNull(),
    /** The topic the message is in; null for the Bot Chat. */
    topic: text("topic"),
    rowId: integer("row_id").notNull(),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    text: text("text").notNull(),
    /** When the message was written; null when Hermes did not say. */
    at: integer("at", { mode: "timestamp_ms" }),
    pinnedBy: text("pinned_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [primaryKey({ columns: [table.botId, table.rowId] })],
);
