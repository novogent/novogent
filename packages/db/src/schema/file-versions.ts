import { sql } from "drizzle-orm";
import { blob, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** The content of handed-over files, by its SHA-256: one row however many versions hold it. */
export const fileContent = sqliteTable("file_content", {
  hash: text("hash").primaryKey(),
  size: integer("size").notNull(),
  // Last, so a read of the columns before it never walks the bytes.
  bytes: blob("bytes", { mode: "buffer" }).notNull(),
});

/**
 * A file a Bot handed over in one conversation, by the path it wrote. A row without versions says
 * that what was handed over until `last_at` is not to be copied again.
 */
export const handedFile = sqliteTable(
  "handed_file",
  {
    id: text("id").primaryKey(),
    botId: text("bot_id").notNull(),
    /** The conversation's session; empty for the Bot Chat, so the unique index covers it. */
    topic: text("topic").default("").notNull(),
    /** Its real path on the Bot's computer, or the lasting id another computer gives it. */
    path: text("path").notNull(),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["image", "file"] }).notNull(),
    /** The newest hand-over that was looked at, or a person's return to an earlier version. */
    lastAt: integer("last_at", { mode: "timestamp_ms" }).notNull(),
  },
  (table) => [uniqueIndex("handed_file_place_idx").on(table.botId, table.topic, table.path)],
);

/** One version of a handed-over file, kept for 90 days and at most ten to a file. */
export const fileVersion = sqliteTable(
  "file_version",
  {
    id: text("id").primaryKey(),
    fileId: text("file_id")
      .notNull()
      .references(() => handedFile.id, { onDelete: "cascade" }),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
    /** The message that handed it over; null for one a person went back to. */
    rowId: integer("row_id"),
    size: integer("size").notNull(),
    /** Its `file_content`; null for a file too large to copy, which is only listed. */
    hash: text("hash"),
    /** When a person went back to an earlier version: that version's time, and who it was. */
    fromAt: integer("from_at", { mode: "timestamp_ms" }),
    usedBy: text("used_by").references(() => user.id, { onDelete: "set null" }),
  },
  (table) => [
    index("file_version_file_idx").on(table.fileId, table.at),
    index("file_version_hash_idx").on(table.hash),
  ],
);

/** How much the kept versions of the company may take, one row with the id `company`. */
export const fileVersionSpace = sqliteTable("file_version_space", {
  id: text("id").primaryKey(),
  bytes: integer("bytes").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
});
