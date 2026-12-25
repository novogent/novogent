import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** How a Bot's tool call ended, as Hermes reports it to the plugin's `post_tool_call` hook. */
export const BOT_ACTION_OUTCOMES = ["ok", "error", "blocked"] as const;

/**
 * One tool call a Bot made, recorded by Novogent's Hermes plugin after Hermes ran it, and kept for
 * BOT_ACTION_DAYS (packages/api/src/schemas/actions.ts). The record
 * keeps the tool, how it ended, how long it took, a short summary of its arguments with secrets
 * hidden and, for a call that was refused, why; never the full arguments or the result, which
 * Hermes's session keeps.
 */
export const botAction = sqliteTable(
  "bot_action",
  {
    id: text("id").primaryKey(),
    /** The Bot, by company ID. */
    botId: text("bot_id").notNull(),
    tool: text("tool").notNull(),
    outcome: text("outcome", { enum: BOT_ACTION_OUTCOMES }).notNull(),
    summary: text("summary").notNull(),
    /** Why it was refused or failed, in the words the Bot read; null when it ran or gave none. */
    reason: text("reason"),
    durationMs: integer("duration_ms").notNull(),
    /** The Hermes session it ran in, which says who may read the summary; null when not named. */
    session: text("session"),
    /** Hermes's id of the call, which the chat's stored step carries; null when not named. */
    call: text("call"),
    /** A routine or a board card started the turn, not a person's message. */
    unattended: integer("unattended", { mode: "boolean" }).default(false).notNull(),
    /** The board card the turn works on, by its company id; null for any other turn. */
    card: text("card"),
    /** Set on the first call of a turn that Hermes refused as a repeat: how often it was made. */
    repeated: integer("repeated"),
    /** When the tool ran, as the plugin saw it. */
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    index("bot_action_bot_idx").on(table.botId, table.at),
    index("bot_action_at_idx").on(table.at),
    index("bot_action_card_idx").on(table.card, table.at),
  ],
);
