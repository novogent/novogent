import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * A routine a Bot suggested, as a card with one press to set it up. A refused one stays on record,
 * so the same one is never suggested again.
 */
export const routineOffer = sqliteTable(
  "routine_offer",
  {
    id: text("id").primaryKey(),
    /** The Bot whose routine it would be, by company ID. */
    botId: text("bot_id").notNull(),
    /** The person in whose own conversation it came up, the only one it shows to; null for all. */
    forUser: text("for_user").references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Why the Bot suggests it, in a sentence. */
    why: text("why").notNull(),
    instruction: text("instruction").notNull(),
    /** When it would run, as `whenSchema` reads it. */
    when: text("when", { mode: "json" }).$type<unknown>().notNull(),
    timezone: text("timezone"),
    /** The accounts it works with, by the names people know them by. */
    accounts: text("accounts", { mode: "json" }).$type<string[]>().notNull().default([]),
    /** It writes to somebody, so setting it up begins with a trial. */
    sends: integer("sends", { mode: "boolean" }).notNull().default(false),
    state: text("state", { enum: ["open", "set_up", "declined"] })
      .notNull()
      .default("open"),
    decidedBy: text("decided_by").references(() => user.id, { onDelete: "set null" }),
    decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
    routineId: text("routine_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("routine_offer_state_idx").on(table.state, table.createdAt)],
);

/**
 * How a person writes, in their own words, which the Bots that draft their mail follow. What was
 * learned from their mail is in `learned_writing`, so that it can be forgotten without these.
 */
export const writingStyle = sqliteTable("writing_style", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  lines: text("lines").notNull().default(""),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }),
});

/**
 * A person's yes to a Bot looking through its connected accounts for what needs them, and the
 * routine that does it. Deleting the row ends it.
 */
export const personalLook = sqliteTable("personal_look", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  botId: text("bot_id").notNull(),
  routineId: text("routine_id").notNull(),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/**
 * Every routine that ever was a person's look. The records of its runs outlive the look and the
 * account, and their words stay that person's.
 */
export const everLook = sqliteTable(
  "ever_look",
  {
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    userId: text("user_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.botId, table.routineId] })],
);

/**
 * What a look or the morning brief saw and did not raise, with the reason. Only the newest ten of a
 * Bot and its reader are kept.
 */
export const leftOut = sqliteTable(
  "left_out",
  {
    id: text("id").primaryKey(),
    botId: text("bot_id").notNull(),
    /** Whose look it was; null for the brief, which everyone who works with the Bot reads. */
    forUser: text("for_user").references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    reason: text("reason").notNull(),
    /** Where it lies, as `cardSourceSchema` reads it. */
    source: text("source", { mode: "json" }).$type<unknown>(),
    /** Somebody wanted it after all, which the next look reads. */
    raisedAt: integer("raised_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("left_out_bot_idx").on(table.botId, table.createdAt)],
);
