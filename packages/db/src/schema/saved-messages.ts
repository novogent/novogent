import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * A message a person keeps to use again. A press puts its text in the message box, and no Bot reads
 * it before it is sent. `shared` is set by an owner alone and offers it to everyone at the company.
 */
export const savedMessage = sqliteTable(
  "saved_message",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    text: text("text").notNull(),
    /** The Bot whose chats offer it; null offers it in every chat. */
    botId: text("bot_id"),
    shared: integer("shared", { mode: "boolean" }).default(false).notNull(),
    /** Its place in the person's own list, the lowest first. */
    position: integer("position").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("saved_message_user_idx").on(table.userId)],
);
