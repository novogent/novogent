import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** One file of a shared template, by its path inside a Hermes profile distribution. */
export interface StoredTemplateFile {
  path: string;
  content: string;
}

/** What a shared template carries, by the names the Bot had when it was shared. */
export interface StoredTemplateParts {
  instructions: boolean;
  skills: string[];
  routines: string[];
}

/**
 * A Bot shared as a template by link: the instructions, skills and routines a person chose, copied
 * as a distribution's files when it was shared, so later changes to the Bot never reach the link.
 * Only the SHA-256 of the link's token is kept. Stopping the share keeps the row and closes the
 * link; sharing again makes a new one.
 */
export const templateShare = sqliteTable(
  "template_share",
  {
    id: text("id").primaryKey(),
    tokenHash: text("token_hash").notNull().unique(),
    botId: text("bot_id").notNull(),
    files: text("files", { mode: "json" }).$type<StoredTemplateFile[]>().notNull(),
    parts: text("parts", { mode: "json" }).$type<StoredTemplateParts>().notNull(),
    sharedBy: text("shared_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
    stoppedAt: integer("stopped_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("template_share_bot_idx").on(table.botId)],
);
