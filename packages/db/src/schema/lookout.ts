import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * What a side note is about: `know`, how something the work rests on works, which the person
 * should understand; `heads_up`, something in this work itself (a choice the Bot made, a result
 * that may be off) that costs them if they miss it.
 */
export const LOOKOUT_TAGS = ["know", "heads_up"] as const;

/**
 * Where a note stands. `open` and `explained` (the person opened it) still show; every other state
 * is the person's answer or the note's end: `asked` went to the Bot with their message, `ignored`
 * showed through two of their messages unanswered, `replaced` gave way to a newer note in the chat.
 */
export const LOOKOUT_STATES = [
  "open",
  "explained",
  "understood",
  "known",
  "dismissed",
  "not_relevant",
  "asked",
  "ignored",
  "replaced",
] as const;

/**
 * A side note the lookout showed one person beside a Bot's chat: the side check's one line, its
 * tag, and the title and explanation it wrote with them, rewritten when the person asks for it more
 * plainly or in more detail. A note is the person's own; what they answered shapes which notes they
 * are offered next.
 */
export const lookoutNote = sqliteTable(
  "lookout_note",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The Bot whose work it is about, by profile name. */
    botId: text("bot_id").notNull(),
    /** The topic it is about; null for the Bot Chat. */
    topic: text("topic"),
    tag: text("tag", { enum: LOOKOUT_TAGS }).notNull(),
    learn: text("learn").notNull(),
    title: text("title").notNull(),
    /** Markdown, as the side check wrote it. */
    explanation: text("explanation").notNull(),
    state: text("state", { enum: LOOKOUT_STATES }).default("open").notNull(),
    /** The person's messages in the chat while the note showed unanswered. */
    passed: integer("passed").default(0).notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
    answeredAt: integer("answered_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("lookout_note_user_at_idx").on(table.userId, table.at),
    index("lookout_note_chat_idx").on(table.userId, table.botId, table.topic, table.state),
  ],
);
