import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/** The icon whoever keeps a topic gave it, seen by everyone who reads it. Hermes has no place for one. */
export const topicIcon = sqliteTable(
  "topic_icon",
  {
    botId: text("bot_id").notNull(),
    /** Hermes's stored session id. */
    topic: text("topic").notNull(),
    icon: text("icon").notNull(),
  },
  (table) => [primaryKey({ columns: [table.botId, table.topic] })],
);

/**
 * What the archiving of quiet topics keeps: when it archived one, which Hermes gives no reason for,
 * and when somebody brought a topic back, so the next look does not archive it again at once.
 */
export const quietTopic = sqliteTable(
  "quiet_topic",
  {
    botId: text("bot_id").notNull(),
    topic: text("topic").notNull(),
    /** Null while the topic is open, or when a person archived it. */
    archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
    backAt: integer("back_at", { mode: "timestamp_ms" }),
  },
  (table) => [primaryKey({ columns: [table.botId, table.topic] })],
);

/** A person's own order of a Bot's pinned topics; one missing from it follows, the latest first. */
export const topicOrder = sqliteTable(
  "topic_order",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    botId: text("bot_id").notNull(),
    topics: text("topics", { mode: "json" }).$type<string[]>().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.botId] })],
);
