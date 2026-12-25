import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/**
 * How a person answered when a Bot asked whether others may know something they said. `kept`: it is
 * in the shared memory. `waiting`: it contradicts a fact there, and whoever is in charge chooses.
 * `refused`: they kept the old one. `private`: the person said no, and the row holds no words.
 */
export const MEMORY_SHARE_STATES = ["kept", "waiting", "refused", "private"] as const;

/** One sentence a person shared from their own conversation. No column says which conversation. */
export const memoryShare = sqliteTable(
  "memory_share",
  {
    /** The digest of the chat and the call that asked, so one card is answered once. */
    id: text("id").primaryKey(),
    /** The key of the shared memory it was for. */
    memory: text("memory").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The sentence as the person saw it; null once it stays private or was refused. */
    text: text("text"),
    /** Its last day, `YYYY-MM-DD`. */
    until: text("until"),
    /** The fact it contradicts and its words, while somebody chooses. */
    replacesId: text("replaces_id"),
    replacesText: text("replaces_text"),
    state: text("state", { enum: MEMORY_SHARE_STATES }).notNull(),
    /** The recorded write that put it in the shared memory. */
    change: text("change"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    /** When somebody in charge saw it or chose; null while it is new to them. */
    seenAt: integer("seen_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("memory_share_memory_idx").on(table.memory, table.createdAt)],
);
