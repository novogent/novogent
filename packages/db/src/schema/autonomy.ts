import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * How far Bots decide alone (ADR-004), where somebody set it: `company`, `team:<member>` or
 * `bot:<id>`, named as budget rules are. The nearest one holds; without any, the policy as it is.
 */
export const autonomy = sqliteTable("autonomy", {
  id: text("id").primaryKey(),
  level: text("level", { enum: ["guided", "standard", "independent"] }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
