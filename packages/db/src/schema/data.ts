import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// The data people and Bots rely on (ADR-024): where each list lives, where it comes from, which Bot
// keeps it and how old it may get. The data itself stays in the working folder or in an app.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** One list, table or record set the company relies on. An archived one is hidden, not deleted. */
export const dataset = sqliteTable(
  "dataset",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    about: text("about").notNull(),
    /** A file or folder of the working folder, or the app whose records it is; else neither. */
    file: text("file"),
    app: text("app"),
    /** Where its facts come from, in words: a service, a mail, a person. */
    source: text("source").notNull(),
    /** The Bot that keeps it, by company ID. */
    keeper: text("keeper").notNull(),
    /** The hours after which it is out of date; null for data that does not age. */
    validHours: integer("valid_hours"),
    /** Whether its keeper gets a card when somebody else changes it. */
    wakes: integer("wakes", { mode: "boolean" }).default(false).notNull(),
    archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
    /** When a Bot last said that it is as its source has it. */
    checkedAt: integer("checked_at", { mode: "timestamp_ms" }).default(now).notNull(),
    /** The newest change its keeper knows of; a later one by somebody else wakes it. */
    seenAt: integer("seen_at", { mode: "timestamp_ms" }).default(now).notNull(),
    /** Cards given out since it went out of date: one to the keeper, then one to the Bot above. */
    asks: integer("asks").default(0).notNull(),
    /** The open card about it. */
    cardId: text("card_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("dataset_archived_at_idx").on(table.archivedAt)],
);
