import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * A Bot that left the company and what became of its work. Hermes deletes a profile's routines with
 * it, so they are written here first; `movedTo` maps each to the routine made from it.
 */
export const botDeparture = sqliteTable(
  "bot_departure",
  {
    botId: text("bot_id").primaryKey(),
    installationId: text("installation_id").notNull(),
    profile: text("profile").notNull(),
    name: text("name").notNull(),
    /** The Bot told of it: its nearest lead in the chart, else the main Bot. */
    lead: text("lead"),
    /** The Bot that took the work over. */
    successor: text("successor"),
    /** The account that deleted it; null when it was deleted outside Novogent. */
    askedBy: text("asked_by"),
    routines: text("routines", { mode: "json" }).$type<unknown[]>().notNull(),
    movedTo: text("moved_to", { mode: "json" }).$type<Record<string, string>>().notNull(),
    /** The card that asks the lead to see to what the server could not move. */
    cardId: text("card_id"),
    leftAt: integer("left_at", { mode: "timestamp_ms" }).default(now).notNull(),
    /** Empty while its work is still to be looked at. */
    settledAt: integer("settled_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("bot_departure_settled_idx").on(table.settledAt)],
);
