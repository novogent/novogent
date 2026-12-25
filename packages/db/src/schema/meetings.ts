import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/**
 * Where a call stands. `waiting`: the Bot asked to be let in; `joined`: it is in the call and nobody
 * was told yet, so it listens to nothing; `noting`: the notice stands in the call's chat.
 */
export const MEETING_STATES = ["starting", "waiting", "joined", "noting", "ended"] as const;

/** Where the notes of an ended call stand; `none` when no words came. */
export const MEETING_NOTES = ["none", "writing", "done", "failed"] as const;

/** Something somebody in the call said they would do. */
export interface MeetingTask {
  text: string;
  /** Who said they would, as the call named them; empty when nobody did. */
  who: string;
  /** By when, in the words of the call; empty when it was not said. */
  when: string;
  /** The card a person made of it. */
  cardId: string | null;
}

/** One person's words without a pause in between. */
export interface MeetingWord {
  who: string;
  said: string;
  /** When they began, in ms. */
  at: number;
}

/**
 * One Google Meet call a person sent a Bot to, and the notes of it, which only that person reads.
 * The link is not kept. `running` is 1 while the call runs and null after, so its unique index lets
 * the company be in one call at a time.
 */
export const meetingNote = sqliteTable(
  "meeting_note",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The Bot in the call, by company ID; its model service writes the notes. */
    botId: text("bot_id").notNull(),
    /** Empty until the calendar or the notes give one. */
    title: text("title").notNull().default(""),
    /** The language spoken in the call, for its captions. */
    language: text("language").notNull(),
    running: integer("running"),
    state: text("state", { enum: MEETING_STATES }).notNull(),
    /** Why it ended, as `meetingEndSchema` reads it. */
    reason: text("reason"),
    /** `off`: Google's captions did not come on; `language`: they stay in another language. */
    captions: text("captions", { enum: ["off", "language"] }),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull(),
    /** When the notice was seen in the call's chat; no words are older. */
    noticeAt: integer("notice_at", { mode: "timestamp_ms" }),
    endedAt: integer("ended_at", { mode: "timestamp_ms" }),
    notes: text("notes", { enum: MEETING_NOTES }).notNull().default("none"),
    /** Why the notes failed, as `notesTroubleSchema` reads it. */
    trouble: text("trouble"),
    /** The writing that may store its result here, and when it began. */
    job: text("job"),
    jobAt: integer("job_at", { mode: "timestamp_ms" }),
    summary: text("summary").notNull().default(""),
    decisions: text("decisions", { mode: "json" }).$type<string[]>().notNull().default([]),
    tasks: text("tasks", { mode: "json" }).$type<MeetingTask[]>().notNull().default([]),
    /** When the person closed its card in the chat or opened the notes. */
    seenAt: integer("seen_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    uniqueIndex("meeting_note_running_idx").on(table.running),
    index("meeting_note_user_idx").on(table.userId, table.startedAt),
  ],
);

/** The words of a call, apart from its notes because they are deleted at `forgetAt`. */
export const meetingWords = sqliteTable(
  "meeting_words",
  {
    meetingId: text("meeting_id")
      .primaryKey()
      .references(() => meetingNote.id, { onDelete: "cascade" }),
    words: text("words", { mode: "json" }).$type<MeetingWord[]>().notNull(),
    forgetAt: integer("forget_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [index("meeting_words_forget_idx").on(table.forgetAt)],
);
