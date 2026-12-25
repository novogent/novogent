import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * A routine whose time passed while its Bot was stopped. It never makes up for it by itself; an
 * owner runs it or leaves it, and either takes the row away.
 */
export const missedRun = sqliteTable(
  "missed_run",
  {
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    name: text("name").notNull(),
    /** The first time that passed. */
    dueAt: integer("due_at", { mode: "timestamp_ms" }).notNull(),
    /** When the Bot was let work again. */
    at: integer("at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.botId, table.routineId] })],
);
