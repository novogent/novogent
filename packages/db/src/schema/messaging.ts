import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/**
 * Whose a messaging app's account is: a message it writes to the Bot alone starts work for that
 * person (ADR-029). `accountId` is the platform's own id of the sender, never a name. Only the
 * person says an account is theirs; every change is a `channelOwner` audit entry with its undo. A
 * restore keeps only what the replaced company still says (restored-access.ts in the installer).
 */
export const messagingAccount = sqliteTable(
  "messaging_account",
  {
    botId: text("bot_id").notNull(),
    platform: text("platform").notNull(),
    accountId: text("account_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.platform, table.accountId] }),
    index("messaging_account_user_idx").on(table.userId),
  ],
);
