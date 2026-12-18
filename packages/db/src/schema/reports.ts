import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Reports (ADR-024): what Bots publish with `publish_report`, from the review routines Novogent sets
// up on the Bot the company picks, from any other routine or for a card. Reports are only added; the weekly
// scorecard is composed from goal measurements when it is read and is never stored.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** The weekly review, the nightly review, or any other report a Bot publishes. */
export const REPORT_KINDS = ["weekly_review", "nightly_review", "report"] as const;

/** One report as its Bot published it. */
export const report = sqliteTable(
  "report",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: REPORT_KINDS }).notNull(),
    /** The Bot that published it, by profile name. */
    botId: text("bot_id").notNull(),
    title: text("title").notNull(),
    /** Markdown, as the Bot wrote it. */
    body: text("body").notNull(),
    /** The Kanban card the report is about, when the Bot named one. */
    cardId: text("card_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("report_created_idx").on(table.createdAt)],
);
