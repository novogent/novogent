import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * The newest Novogent version whose notes a person has read, so "What's new" opens once per update
 * on whichever device they use next. A missing row is a person who has not opened the app since
 * the row began; their first visit records the running version without showing notes.
 */
export const whatsNewSeen = sqliteTable("whats_new_seen", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  version: text("version").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(now)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});
