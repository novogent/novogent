import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** The morning brief, something a person should come back to, or a date coming up. */
export const BOT_CARD_KINDS = ["brief", "follow_up", "deadline"] as const;
export const BOT_CARD_RATINGS = ["helpful", "not_helpful"] as const;
export const BOT_CARD_REASONS = ["known", "not_mine", "small"] as const;

/**
 * A card a Bot raised for the company's people with `raise_card`. It shows from `show_at` until a
 * person marks it done; who postpones it does so for themselves (`put_off`). The rating is what the
 * Bot reads back about its cards, and `told_at` keeps a card from being announced twice.
 */
export const botCard = sqliteTable(
  "bot_card",
  {
    id: text("id").primaryKey(),
    /** The Bot that raised it, by company ID. */
    botId: text("bot_id").notNull(),
    kind: text("kind", { enum: BOT_CARD_KINDS }).notNull(),
    title: text("title").notNull(),
    /** Markdown, as the Bot wrote it. */
    body: text("body").notNull(),
    /** Why the Bot raised it, in a few sentences. */
    why: text("why"),
    /** Where it comes from, as `cardSourceSchema` reads them. */
    sources: text("sources", { mode: "json" }).$type<unknown[]>().notNull().default([]),
    /** The short answers the Bot offers; one opens a topic with it. */
    replies: text("replies", { mode: "json" }).$type<string[]>().notNull().default([]),
    dueAt: integer("due_at", { mode: "timestamp_ms" }),
    showAt: integer("show_at", { mode: "timestamp_ms" }).notNull(),
    /** The Kanban card the card is about, when the Bot named one. */
    taskId: text("task_id"),
    /** The person in whose own conversation the Bot raised it, the only one it is for; null for all. */
    forUser: text("for_user"),
    rating: text("rating", { enum: BOT_CARD_RATINGS }),
    ratedBy: text("rated_by").references(() => user.id, { onDelete: "set null" }),
    ratedAt: integer("rated_at", { mode: "timestamp_ms" }),
    /** Why it did not help, and the person's own sentence on it. */
    reason: text("reason", { enum: BOT_CARD_REASONS }),
    reasonNote: text("reason_note"),
    /** The Bot raises fewer from this card on, because nobody answered its cards for two weeks. */
    quieter: integer("quieter", { mode: "boolean" }).default(false).notNull(),
    postponed: integer("postponed").default(0).notNull(),
    doneAt: integer("done_at", { mode: "timestamp_ms" }),
    doneBy: text("done_by").references(() => user.id, { onDelete: "set null" }),
    toldAt: integer("told_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    index("bot_card_bot_idx").on(table.botId),
    index("bot_card_open_idx").on(table.doneAt, table.showAt),
  ],
);
