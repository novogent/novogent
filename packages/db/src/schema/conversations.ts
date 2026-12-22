import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * Whose conversation each Hermes session of a Bot is (ADR-029). A session without a row is nobody's
 * and opens for nobody. `userId` has no foreign key, because a row outlives its account: the
 * conversation never becomes free for the next person to take.
 */
export const botConversation = sqliteTable(
  "bot_conversation",
  {
    botId: text("bot_id").notNull(),
    /** Hermes's stored session id, or `Bot Chat` for the session Hermes finds by that title. */
    session: text("session").notNull(),
    userId: text("user_id").notNull(),
    /** The person's one conversation the Bot opens on; every other row is a topic. */
    main: integer("main", { mode: "boolean" }).notNull(),
    /** The title the person gave a topic, which Hermes may hold numbered: it keeps titles unique. */
    title: text("title"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.session] }),
    uniqueIndex("bot_conversation_main_idx")
      .on(table.botId, table.userId)
      .where(sql`${table.main} = 1`),
    index("bot_conversation_user_idx").on(table.userId, table.botId),
  ],
);
