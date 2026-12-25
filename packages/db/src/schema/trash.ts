import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * A deleted Bot or topic that can still come back. Hermes keeps it, parked or archived, until its
 * time is over; a Bot's own topics go and return with it and have no row for that.
 */
export const trash = sqliteTable(
  "trash",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: ["bot", "topic"] }).notNull(),
    botId: text("bot_id").notNull(),
    /** The topic's session; null for a Bot. */
    topic: text("topic"),
    /** The Bot's name or the topic's title; null for a topic that had none. */
    name: text("name"),
    installationId: text("installation_id"),
    /** A Bot's Hermes profile and the proof of its folder, by which it is known again. */
    profile: text("profile"),
    proof: text("proof"),
    /** The topic was archived before it was deleted, so it returns to the archive. */
    archived: integer("archived", { mode: "boolean" }).default(false).notNull(),
    /** The account that deleted it. */
    deletedBy: text("deleted_by"),
    deletedAt: integer("deleted_at", { mode: "timestamp_ms" }).default(now).notNull(),
    /** Why the last try to delete it for good failed, and when that was. */
    failure: text("failure", { enum: ["unreachable", "busy", "refused"] }),
    triedAt: integer("tried_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("trash_bot_idx").on(table.botId, table.topic)],
);
