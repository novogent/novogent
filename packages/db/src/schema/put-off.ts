import { sql } from "drizzle-orm";
import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * Something that waits, put off by one person for themselves; it goes on waiting for everybody else.
 * `item` is the key For you gives it, `raised:<id>` for a card a Bot raised. `mark` is how it stood
 * then: a Bot that asks something new on the same item changes it, and the item is back at once.
 */
export const putOff = sqliteTable(
  "put_off",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    item: text("item").notNull(),
    until: integer("until", { mode: "timestamp_ms" }).notNull(),
    mark: text("mark").notNull().default(""),
    /** When it was put off. */
    since: integer("since", { mode: "timestamp_ms" }).default(now).notNull(),
    /** When the person was told that a raised card is back. */
    toldAt: integer("told_at", { mode: "timestamp_ms" }),
  },
  (table) => [primaryKey({ columns: [table.userId, table.item] })],
);
