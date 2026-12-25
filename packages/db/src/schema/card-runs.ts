import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { ACTOR_KINDS } from "./company";

// Work that is running (ADR-024). Hermes keeps the card and its attempts; how the attempt under way
// gets on, and what a card asked for before somebody changed it, are kept here.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** How the newest attempt at a card gets on, from what the plugin reports of its steps. */
export const cardPulse = sqliteTable("card_pulse", {
  /** The card's id on the company's board. */
  cardId: text("card_id").primaryKey(),
  /** When its Bot was last heard of, on whichever step. */
  heardAt: integer("heard_at", { mode: "timestamp_ms" }).notNull(),
  /** When a step last ended without an error. */
  progressAt: integer("progress_at", { mode: "timestamp_ms" }),
  /** The step that runs now: its tool, Hermes's id of the call and when it began. */
  tool: text("tool"),
  call: text("call"),
  callAt: integer("call_at", { mode: "timestamp_ms" }),
  /** The newest comment, by its number on its own board, that reached the Bot in its run. */
  readThrough: integer("read_through"),
  /** The attempt somebody was asked to look at, by when it began (ms), and since when it was quiet. */
  askedAttempt: integer("asked_attempt"),
  quietSince: integer("quiet_since", { mode: "timestamp_ms" }),
  /** The Bot that looks at it; null when the person who gave the card was told. */
  lookerBotId: text("looker_bot_id"),
});

/**
 * Each time the server asked somebody to see to work that went quiet: a Bot with a card on the
 * board, or at last a person. It is what keeps a restart from asking twice.
 */
export const quietAsk = sqliteTable(
  "quiet_ask",
  {
    /** What went quiet, since when and, for a stuck card, how far up it was raised. */
    key: text("key").primaryKey(),
    /** The card that went quiet, by its company id; null for a goal. */
    aboutId: text("about_id"),
    /** The Bot that was asked; null when a person was. */
    botId: text("bot_id"),
    /** The card that Bot was given, on the company's board. */
    cardId: text("card_id"),
    /** When that card was seen closed. */
    closedAt: integer("closed_at", { mode: "timestamp_ms" }),
    /** What the person was shown (`bot_card`), until the stuck card moves on. */
    shownId: text("shown_id"),
    at: integer("at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [
    index("quiet_ask_about_idx").on(table.aboutId, table.at),
    index("quiet_ask_card_idx").on(table.cardId),
  ],
);

/** What a card asks for, as people read it. */
export interface CardWords {
  title: string;
  body: string;
  doneWhen: string[];
  /** What its Bot does before it asks. */
  handling: "handle" | "plan" | "prepare";
}

/** A task changed while a Bot was on it: both versions, and who changed it. */
export const cardChange = sqliteTable(
  "card_change",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id").notNull(),
    byKind: text("by_kind", { enum: ACTOR_KINDS }).notNull(),
    byId: text("by_id"),
    /** The name it was signed with, which outlives the account. */
    byName: text("by_name").notNull(),
    before: text("before", { mode: "json" }).$type<CardWords>().notNull(),
    after: text("after", { mode: "json" }).$type<CardWords>().notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("card_change_card_idx").on(table.cardId, table.at)],
);
