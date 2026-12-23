import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/**
 * A message a person wrote and has not sent, so they can go on with it on another of their devices.
 * `chat` is the client's own key for the box it stands in: a Bot, a Bot's topic or a group. Sending
 * or emptying the box deletes the row, and nobody else reads it, a Bot included.
 */
export const chatDraft = sqliteTable(
  "chat_draft",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    chat: text("chat").notNull(),
    text: text("text").notNull(),
    /** The words quoted from replies with the person's comments, as `draftQuoteSchema` reads them. */
    quotes: text("quotes", { mode: "json" }).$type<unknown[]>().notNull().default([]),
    /** Names this version of the text; every save has a later one. */
    savedAt: integer("saved_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.chat] })],
);
