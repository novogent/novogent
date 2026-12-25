import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * Something one person asked of several colleagues, each of whom has a Bot of their own choice do
 * it. Only the author reads who answered what; a colleague reads the request and their own answer.
 */
export const colleagueRequest = sqliteTable(
  "colleague_request",
  {
    id: text("id").primaryKey(),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The Bot that wrote it for the author; null when they wrote it themselves. */
    botId: text("bot_id"),
    title: text("title").notNull(),
    /** What each colleague's Bot is asked to do, which they read and may change first. */
    prompt: text("prompt").notNull(),
    dueAt: integer("due_at", { mode: "timestamp_ms" }).notNull(),
    /** When whoever has not answered is reminded; null once done, and for one due too soon. */
    remindAt: integer("remind_at", { mode: "timestamp_ms" }),
    /** When the author was told that everybody answered or that its time came, whichever was first. */
    toldAt: integer("told_at", { mode: "timestamp_ms" }),
    withdrawnAt: integer("withdrawn_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("colleague_request_author_idx").on(table.authorId)],
);

/** Where one colleague stands with a request. Nothing their Bot wrote is here until they send it. */
export const colleagueAnswer = sqliteTable(
  "colleague_answer",
  {
    requestId: text("request_id")
      .notNull()
      .references(() => colleagueRequest.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    state: text("state", { enum: ["waiting", "accepted", "answered", "declined"] })
      .default("waiting")
      .notNull(),
    /** The Bot they chose and their own topic with it, once they accepted. */
    botId: text("bot_id"),
    topic: text("topic"),
    /**
     * What they sent the author: the answer, or a word with a no. While the state is not settled it
     * is an answer they took back, which only they read.
     */
    text: text("text"),
    /** When they sent an answer or said no. */
    settledAt: integer("settled_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    primaryKey({ columns: [table.requestId, table.userId] }),
    index("colleague_answer_user_idx").on(table.userId),
  ],
);
