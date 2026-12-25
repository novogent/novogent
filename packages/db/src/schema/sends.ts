import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * An owner's "no" to letting a Bot send one way alone, or to holding it again (ADR-024). The
 * suggestion for the same Bot and way stays away until `until`.
 */
export const sendTrustLeft = sqliteTable(
  "send_trust_left",
  {
    /** The Bot, by company ID. */
    botId: text("bot_id").notNull(),
    /** A tool's name, or `terminal:` and the kind of sending command. */
    way: text("way").notNull(),
    until: integer("until", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.botId, table.way] })],
);
