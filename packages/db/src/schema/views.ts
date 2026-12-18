import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { ACTOR_KINDS } from "./company";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * Every version of a view a Bot registered for replies: the page it draws (an HTML template that
 * reads the reply's data), the shape that data takes and a sample of it. A save adds a row and a
 * removal adds one marked removed, so a reply always draws with the version live when it was
 * written. A view's current state is its latest row.
 */
export const chatView = sqliteTable(
  "chat_view",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
    removed: integer("removed", { mode: "boolean" }).default(false).notNull(),
    title: text("title").notNull(),
    /** When a Bot should use the view, in a line every Bot's prompt lists. */
    use: text("use").notNull(),
    template: text("template").notNull(),
    /** The JSON Schema a reply's data must meet. */
    schema: text("schema", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    sample: text("sample", { mode: "json" }).$type<unknown>(),
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
    actorId: text("actor_id"),
  },
  (table) => [index("chat_view_name_at_idx").on(table.name, table.at)],
);
