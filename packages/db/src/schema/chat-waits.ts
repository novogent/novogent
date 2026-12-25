import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** The one thing a Bot waits for in a chat. */
export type WaitCondition =
  | { kind: "page"; url: string; text: string; gone: boolean }
  | { kind: "card"; cardId: string; states: string[] }
  | { kind: "answer"; decisionId: string }
  /**
   * The late answer to a question the Bot put to the Bot `botId`, in the conversation `topic` there
   * (null for its Bot Chat). The same delivery handed over again reads its receipt.
   */
  | {
      kind: "teammate";
      botId: string;
      topic: string | null;
      delivery: { id: string; message: string; from: { profile: string; handle: string } };
    }
  /** With `after`, the chat's newest message of a person then, a newer one makes it needless. */
  | { kind: "time"; after?: number };

/**
 * Why a wait ended. `gone`: the person may no longer use the chat, or what it waited for is gone.
 * `failed`: the chat could not go on, however often it was tried. `written`: a person wrote in the
 * chat first. `missed`: its time was more than an hour ago when the Bot could go on.
 */
export const WAIT_ENDS = [
  "met",
  "deadline",
  "canceled",
  "gone",
  "failed",
  "written",
  "missed",
] as const;

/**
 * A person's "tell me when" in one chat: a condition, a deadline and what the Bot does next. No
 * model runs while it waits. An ended one is kept for a while, with who ended it and why.
 */
export const chatWait = sqliteTable(
  "chat_wait",
  {
    id: text("id").primaryKey(),
    botId: text("bot_id").notNull(),
    /** Null for the Bot's own Bot Chat. */
    topic: text("topic"),
    /** Who asked for it; it goes on with this person's rights, looked at again then. */
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    condition: text("condition", { mode: "json" }).$type<WaitCondition>().notNull(),
    /** What it waits for, in a few words of the person's language. */
    label: text("label").notNull(),
    /** What the Bot does once the condition holds. */
    next: text("next").notNull(),
    until: integer("until", { mode: "timestamp_ms" }).notNull(),
    /** How many the Bot set in a row without a person's message; 0 for one a person asked for. */
    chain: integer("chain").default(0).notNull(),
    /** Set once the condition holds or the time is up, until the chat goes on. */
    due: text("due", { enum: ["met", "deadline"] }),
    /** Failed tries to go on with the chat. */
    attempts: integer("attempts").default(0).notNull(),
    lookedAt: integer("looked_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
    endedAt: integer("ended_at", { mode: "timestamp_ms" }),
    end: text("end", { enum: WAIT_ENDS }),
    /** The person who canceled it; null when it ended by itself. */
    endedBy: text("ended_by").references(() => user.id, { onDelete: "set null" }),
  },
  (table) => [index("chat_wait_chat_idx").on(table.botId, table.endedAt)],
);
