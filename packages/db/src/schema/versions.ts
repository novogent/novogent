import { sql } from "drizzle-orm";
import { integer, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * The columns that open a table of versions: a save adds a row, a removal adds one marked removed,
 * and the latest row of a name is its current state.
 */
export const versionColumns = () => ({
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  removed: integer("removed", { mode: "boolean" }).default(false).notNull(),
  title: text("title").notNull(),
});
