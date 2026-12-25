import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

/**
 * The last day a remembered fact holds. The memory service keeps no date with a fact, so the day
 * stands here under the fact's memory and its id there, and moves with it when an edit gives the
 * fact another id.
 */
export const memoryEnd = sqliteTable(
  "memory_end",
  {
    memory: text("memory").notNull(),
    factId: text("fact_id").notNull(),
    /** `2027-01-06`, the last day on the company's clock. */
    until: text("until").notNull(),
    /** A Bot inferred the day from the words rather than read it in them. */
    guessed: integer("guessed", { mode: "boolean" }).default(false).notNull(),
    /** A Bot dated a fact about somebody's health: it stays in use until a person says it is over. */
    asks: integer("asks", { mode: "boolean" }).default(false).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.memory, table.factId] }),
    index("memory_end_until_idx").on(table.until),
  ],
);

/**
 * Which facts a Bot was given for a message, or which change it made to a memory while it answered.
 * It holds ids and never a fact's words, so a fact forgotten later stays forgotten here.
 */
export const memoryTrace = sqliteTable(
  "memory_trace",
  {
    id: text("id").primaryKey(),
    kind: text("kind", { enum: ["used", "wrote"] }).notNull(),
    botId: text("bot_id").notNull(),
    /** The topic the reply is in; null for the Bot Chat and in a group. */
    topic: text("topic"),
    /** The group the reply is in; null in a Bot's chat. */
    room: text("room"),
    /** The recalled facts as `[{ id, memory, observed }]`; empty for a change. */
    facts: text("facts", { mode: "json" }).$type<unknown[]>().notNull().default([]),
    /** The recorded change; null for recalled facts. */
    entryId: text("entry_id"),
    at: integer("at", { mode: "timestamp_ms" })
      .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
      .notNull(),
  },
  (table) => [
    index("memory_trace_chat_idx").on(table.botId, table.topic, table.at),
    index("memory_trace_room_idx").on(table.room, table.at),
  ],
);

/**
 * What a Bot sorted out of a text a person brought from another assistant, until they keep it, leave
 * it or a week passes. No Bot remembers or follows any of it before they say so.
 */
export const bringOverDraft = sqliteTable("bring_over_draft", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  botId: text("bot_id").notNull(),
  /** The lines, as `broughtLineSchema` reads them. */
  lines: text("lines", { mode: "json" }).$type<unknown[]>().notNull(),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
});

/**
 * What a person's newest import added, so one press takes it back: the ids of the changes, rules,
 * skills and routines, and none of their words.
 */
export const bringOverKept = sqliteTable("bring_over_kept", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  /** The parts, as `keptPartSchema` reads them. */
  parts: text("parts", { mode: "json" }).$type<unknown[]>().notNull(),
  at: integer("at", { mode: "timestamp_ms" }).notNull(),
});
