import { sql } from "drizzle-orm";
import { blob, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * Where a message for later stands. `waiting`: it goes at `send_at`. `sending`: it is on its way.
 * `late`: it went after its time, which its writer is told once. `unsent`: it could not go, for
 * `problem`, and stays until its writer decides. `held`: it goes once its stopped Bot may work.
 */
export const LATER_STATES = ["waiting", "sending", "late", "unsent", "held"] as const;

/**
 * Why a message did not go. `gone`: its writer may no longer write in that chat, or it was deleted.
 * `readers`: other people read the chat than when it was written. `missed`: the server was off at
 * its time and for a day after. `unknown`: it broke off on the way, so it may have arrived. `old`:
 * its Bot worked again only more than a day after it was written.
 */
export const LATER_PROBLEMS = [
  "gone",
  "readers",
  "paused",
  "budget",
  "unreachable",
  "missed",
  "refused",
  "unknown",
  "old",
] as const;

/**
 * A message a person wrote to be sent at a time they picked. Nobody else reads it until then, a Bot
 * included, and one that went leaves no row. `chat` is named as `chat_seen` names it.
 */
export const laterMessage = sqliteTable(
  "later_message",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    chat: text("chat").notNull(),
    text: text("text").notNull(),
    /** The readers its writer saw, in a chat several people read. */
    audience: text("audience"),
    sendAt: integer("send_at", { mode: "timestamp_ms" }).notNull(),
    state: text("state", { enum: LATER_STATES }).default("waiting").notNull(),
    problem: text("problem", { enum: LATER_PROBLEMS }),
    /** Names what is sent now: the same number never arrives twice, a changed message has a new one. */
    version: integer("version").default(1).notNull(),
    /** When its writer sent it to a Bot that was stopped; null for one set for a time. */
    heldSince: integer("held_since", { mode: "timestamp_ms" }),
    /** When its writer took it back; its undo clears it, and an old one is let go. */
    takenAt: integer("taken_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    index("later_message_user_idx").on(table.userId),
    index("later_message_due_idx").on(table.state, table.sendAt),
  ],
);

/** A file that goes with a message for later. One no message took is let go after an hour. */
export const laterFile = sqliteTable(
  "later_file",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    messageId: text("message_id").references(() => laterMessage.id, { onDelete: "cascade" }),
    /** Its place among the message's files. */
    place: integer("place").default(0).notNull(),
    name: text("name").notNull(),
    type: text("type").notNull(),
    size: integer("size").notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
    // Last, so a read of the columns before it never walks the bytes.
    bytes: blob("bytes", { mode: "buffer" }).notNull(),
  },
  (table) => [
    index("later_file_message_idx").on(table.messageId),
    index("later_file_user_idx").on(table.userId),
  ],
);
