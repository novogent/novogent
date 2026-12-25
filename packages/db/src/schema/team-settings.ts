import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * The model a team works with (`team:<member>`), and for a Bot (`bot:<id>`) the one it was last
 * given. `own`: somebody chose it for that Bot, so no team changes it.
 */
export const modelChoice = sqliteTable("model_choice", {
  id: text("id").primaryKey(),
  service: text("service").notNull(),
  model: text("model").notNull(),
  own: integer("own", { mode: "boolean" }).default(false).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});

/** A team an owner paused, by its lead; every Bot in it as the chart stands is stopped. */
export const teamPause = sqliteTable("team_pause", {
  team: text("team").primaryKey(),
  pausedBy: text("paused_by"),
  pausedAt: integer("paused_at", { mode: "timestamp_ms" }).notNull(),
});
