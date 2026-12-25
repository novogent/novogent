import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { WORK_KINDS } from "./work-usage";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** The id of the limit on starts without a person, which counts for the whole workspace. */
export const STARTS_LIMIT = "starts";

/**
 * What starts a Bot's turn without a person: a routine, a card, another Bot's question, or the end
 * of what it waited for in a chat.
 */
export const START_KINDS = ["routine", "card", "teammate", "wait"] as const;

/**
 * A limit on work rather than on money, for Bots whose model runs on a plan (ADR-024). The row
 * `starts` counts turns nobody asked for in the last 24 hours; without the row the default counts.
 * Every other id is a budget's (`company`, `bot:<Bot ID>`, `team:<member key>`) and limits the
 * tokens used in a `period`. At the limit unattended work waits and chats go on.
 */
export const workLimit = sqliteTable("work_limit", {
  id: text("id").primaryKey(),
  /** The Bot it limits, by company ID; null for the workspace's and a team's. */
  botId: text("bot_id"),
  /** The member whose team it limits, as a budget names it. */
  team: text("team"),
  /** Starts, or tokens in the period; null turns the limit on starts off. */
  amount: integer("amount"),
  period: text("period", { enum: ["day", "week"] })
    .default("day")
    .notNull(),
  /** What a person allowed on top, and until when. */
  extra: integer("extra").default(0).notNull(),
  extraUntil: integer("extra_until", { mode: "timestamp_ms" }),
  /** Unattended work waits since then; null while it may start. */
  reachedAt: integer("reached_at", { mode: "timestamp_ms" }),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
  updatedBy: text("updated_by"),
});

/**
 * One turn that no person started, kept two days for the limit on starts. A start that then failed
 * stays, because a loop produces those too; a `refused` one never reached a model and counts not.
 */
export const unattendedStart = sqliteTable(
  "unattended_start",
  {
    botId: text("bot_id").notNull(),
    /** Hermes's id of the turn. */
    turn: text("turn").notNull(),
    kind: text("kind", { enum: START_KINDS }).notNull(),
    /** The routine's or card's id in the Bot's own Hermes, or the wait's; empty for a teammate's question. */
    workId: text("work_id").default("").notNull(),
    refused: integer("refused", { mode: "boolean" }).default(false).notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.turn] }),
    index("unattended_start_at_idx").on(table.at),
  ],
);

/**
 * The tokens a Bot used in an hour and for which work, from the growth of `work_usage` between two
 * readings: a session runs for weeks, so its own row cannot say what a day used. Input, output and
 * newly cached text count; text read again from the cache does not. Kept five weeks.
 */
export const workHour = sqliteTable(
  "work_hour",
  {
    botId: text("bot_id").notNull(),
    hour: integer("hour", { mode: "timestamp_ms" }).notNull(),
    kind: text("kind", { enum: WORK_KINDS }).notNull(),
    workId: text("work_id").notNull(),
    tokens: integer("tokens").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.hour, table.kind, table.workId] }),
    index("work_hour_hour_idx").on(table.hour),
  ],
);
