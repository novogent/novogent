import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * A message one person asked to be reminded of; nobody else reads it and no Bot hears of it. `text`
 * keeps the message's first words, so the reminder still says what it was about once the message is
 * gone. `chat` is named as `chat_seen` names it, and `rowId` is the message's row in Hermes's session
 * store, null in a group.
 */
export const reminder = sqliteTable(
  "reminder",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    chat: text("chat").notNull(),
    rowId: integer("row_id"),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    text: text("text").notNull(),
    remindAt: integer("remind_at", { mode: "timestamp_ms" }).notNull(),
    /** When the person was told, for the time it holds now. */
    toldAt: integer("told_at", { mode: "timestamp_ms" }),
    /** Set by Done; its undo clears it, and an old one is let go. */
    doneAt: integer("done_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("reminder_user_idx").on(table.userId)],
);
