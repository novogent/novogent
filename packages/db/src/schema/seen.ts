import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/**
 * How far one person read a conversation, so what is unread is the same on each of their devices.
 * `chat` names a Bot Chat, a topic or a group (`packages/api/src/schemas/seen.ts`). `seen` is where
 * the conversation stood when they last looked, its last message's time in ms or a group's `seq`,
 * and -1 once they marked it as unread. Nobody else reads it.
 */
export const chatSeen = sqliteTable(
  "chat_seen",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    chat: text("chat").notNull(),
    seen: integer("seen").notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.chat] })],
);
