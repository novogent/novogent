import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** How a Bot's tool call ended, as Hermes reports it to the plugin's `post_tool_call` hook. */
export const BOT_ACTION_OUTCOMES = ["ok", "error", "blocked"] as const;

/**
 * One tool call a Bot made, recorded by Novogent's Hermes plugin after Hermes ran it, and kept for
 * BOT_ACTION_DAYS (packages/api/src/schemas/actions.ts). The record
 * keeps the tool, how it ended, how long it took and a short summary of its arguments with secrets
 * hidden, never the full arguments or the result; Hermes's session keeps those.
 */
export const botAction = sqliteTable(
  "bot_action",
  {
    id: text("id").primaryKey(),
    /** The Bot, by profile name. */
    botId: text("bot_id").notNull(),
    tool: text("tool").notNull(),
    outcome: text("outcome", { enum: BOT_ACTION_OUTCOMES }).notNull(),
    summary: text("summary").notNull(),
    durationMs: integer("duration_ms").notNull(),
    /** When the tool ran, as the plugin saw it. */
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    index("bot_action_bot_idx").on(table.botId, table.at),
    index("bot_action_at_idx").on(table.at),
  ],
);
