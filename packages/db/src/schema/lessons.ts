import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/**
 * Something a person handed a Bot to learn from, and what the Bot said about it. Pasted text stays
 * in the chat; the row holds only what names each source.
 */
export const lesson = sqliteTable(
  "lesson",
  {
    /** `lesson-<16 hex>`. */
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    botId: text("bot_id").notNull(),
    /** The topic it was handed over in; null for the Bot Chat. */
    topic: text("topic"),
    /** The sources, as `lessonSourceSchema` reads them. */
    sources: text("sources", { mode: "json" }).$type<unknown[]>().notNull(),
    /** What the person said matters in it. */
    note: text("note"),
    keepRecording: integer("keep_recording", { mode: "boolean" }).default(false).notNull(),
    /** What the Bot left out and why, as `lessonLeftSchema` reads it. */
    leftOut: text("left_out", { mode: "json" }).$type<unknown[]>().notNull().default([]),
    /** What the Bot asks about a recording. */
    questions: text("questions", { mode: "json" }).$type<unknown[]>().notNull().default([]),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("lesson_user_bot_idx").on(table.userId, table.botId, table.startedAt)],
);

/** One thing a Bot took from a lesson: a skill, a fact or a rule it proposes, with where it stands. */
export const lessonItem = sqliteTable(
  "lesson_item",
  {
    id: text("id").primaryKey(),
    lessonId: text("lesson_id")
      .notNull()
      .references(() => lesson.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["skill", "fact", "rule"] }).notNull(),
    /** `<bot ID>:<name>` for a skill, the rule's id once it holds; null for a fact and a proposal. */
    target: text("target"),
    /** The rule as `lessonRuleSchema` reads it; null for the rest. A fact's words stay in its memory. */
    rule: text("rule", { mode: "json" }).$type<unknown>(),
    /** The place of its source in the lesson's list. */
    source: integer("source").notNull(),
    /** Where in the source: a page, a chapter, a minute. */
    place: text("place"),
    /** The sentence of the source it comes from; never kept for a fact. */
    quote: text("quote"),
    /** The Bot had this skill before, and the lesson changed it. */
    changed: integer("changed", { mode: "boolean" }).default(false).notNull(),
    /** The recorded changes that made it, oldest first. */
    changes: text("changes", { mode: "json" }).$type<unknown[]>().notNull().default([]),
    state: text("state", { enum: ["saved", "waits", "undone"] }).notNull(),
    at: integer("at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("lesson_item_lesson_idx").on(table.lessonId),
    index("lesson_item_target_idx").on(table.kind, table.target),
  ],
);
