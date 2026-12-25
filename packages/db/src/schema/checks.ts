import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { ACTOR_KINDS } from "./company";

// Work another Bot checks (ADR-024). Hermes keeps the card, its review and every attempt; who is to
// check it and what each check found are kept here, because Hermes keeps neither.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** The Bot that checks a card before it counts as done, for the cards that have one. */
export const cardCheck = sqliteTable("card_check", {
  /** The card's id on the company's board. */
  cardId: text("card_id").primaryKey(),
  checkerBotId: text("checker_bot_id").notNull(),
  /** Who did the work, once it was handed to the check: Hermes gives the card to the checker then. */
  makerBotId: text("maker_bot_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/** One line of what done means, as it read at the check, and what the checker found. */
export interface CheckedLine {
  text: string;
  met: boolean;
  /** The file, link or sentence that shows it. */
  proof: string;
}

/** A later card that a return put back, and where it stood before. */
export interface RestartedCard {
  id: string;
  status: string;
}

/** One judgment of finished work: a Bot's check of its lines, or a person sending it back. */
export const cardVerdict = sqliteTable(
  "card_verdict",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id").notNull(),
    /** Whose work it was; null when no Bot held the card. */
    makerBotId: text("maker_bot_id"),
    byKind: text("by_kind", { enum: ACTOR_KINDS }).notNull(),
    byId: text("by_id"),
    /** Which check in a row it was, from 1; 0 for work sent back by hand. */
    round: integer("round").notNull(),
    /** When the check began, on the clock of the card's own computer (ms); null for a return. */
    begun: integer("begun"),
    passed: integer("passed", { mode: "boolean" }).notNull(),
    lines: text("lines", { mode: "json" }).$type<CheckedLine[]>().notNull(),
    /** What is left to do or to know, in the checker's words. */
    left: text("left"),
    /** The cards a return put back with this one; null for a check, or when they could not be read. */
    restarted: text("restarted", { mode: "json" }).$type<RestartedCard[]>(),
    /** When a return was taken back. */
    undoneAt: integer("undone_at", { mode: "timestamp_ms" }),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    index("card_verdict_card_idx").on(table.cardId, table.at),
    index("card_verdict_maker_idx").on(table.makerBotId, table.at),
  ],
);
