import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * Where a person's answer to learning from their sent mail stands. `offered`: a Bot asked them;
 * `declined`: they said not now. The others follow their own yes, which `allowedAt` keeps.
 */
export const SENT_MAIL_STATES = ["offered", "declined", "reading", "read", "failed"] as const;

/** Which part of the mailbox the person let Novogent read. */
export type SentMailScope =
  | { kind: "label"; id: string; name: string }
  | { kind: "search"; words: string };

/**
 * A person's yes to learning how they answer from mail they sent, and how far the reading got. No
 * mail is kept, only which conversations were read; forgetting deletes the row.
 */
export const sentMailLearning = sqliteTable("sent_mail_learning", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  state: text("state", { enum: SENT_MAIL_STATES }).notNull(),
  /** The Bot whose model service reads the mail, by company ID. */
  botId: text("bot_id"),
  /** The connected account, by its id there, and the address the person knows it by. */
  accountId: text("account_id"),
  mailbox: text("mailbox"),
  scope: text("scope", { mode: "json" }).$type<SentMailScope>(),
  /** The conversations read so far, by the mail service's ids. */
  threads: text("threads", { mode: "json" }).$type<string[]>().notNull().default([]),
  /** The last reading left conversations that fit. */
  more: integer("more", { mode: "boolean" }).notNull().default(false),
  /** Why the last reading failed, as `sentMailTroubleSchema` reads it. */
  trouble: text("trouble"),
  /** The reading that may write here; a result of another one is dropped. */
  job: text("job"),
  startedAt: integer("started_at", { mode: "timestamp_ms" }),
  allowedAt: integer("allowed_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

export const LEARNED_KINDS = ["tone", "answer", "rule"] as const;

/**
 * One thing learned from a person's mail. Bots follow only what the person kept; what they dropped
 * is deleted. A `rule` is a guess about how the person decides, so it waits for their own yes.
 */
export const learnedWriting = sqliteTable(
  "learned_writing",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: LEARNED_KINDS }).notNull(),
    /** What people asked, for an answer. */
    question: text("question"),
    text: text("text").notNull(),
    /** In how many of the conversations read it came up. */
    times: integer("times").notNull().default(1),
    kept: integer("kept", { mode: "boolean" }).notNull().default(false),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("learned_writing_user_idx").on(table.userId, table.createdAt)],
);
