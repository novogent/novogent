import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * What a person said about a routine's worth: it is `needed` however quiet it is, so it never
 * stands in "Worth a look", and how long its job takes by hand. Both are the person's words.
 */
export const routineWorth = sqliteTable(
  "routine_worth",
  {
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    needed: integer("needed", { mode: "boolean" }).default(false).notNull(),
    byHandMinutes: integer("by_hand_minutes"),
  },
  (table) => [primaryKey({ columns: [table.botId, table.routineId] })],
);

/** A routine's result somebody opened. It never says who: the list judges routines, not people. */
export const routineOpening = sqliteTable(
  "routine_opening",
  {
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    runId: text("run_id").notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [primaryKey({ columns: [table.botId, table.routineId, table.runId] })],
);

/** A finding of "Worth a look" somebody left alone, which stays away until `until`. */
export const worthLeft = sqliteTable("worth_left", {
  /** `routine:<bot>:<routine>` or `bot:<bot>`. */
  id: text("id").primaryKey(),
  until: integer("until", { mode: "timestamp_ms" }).notNull(),
});

/**
 * A turn in which Hermes refused a call the Bot kept repeating, one row a turn, kept as long as the
 * Bot's actions. `told`: it went to a person, because the turn went on repeating or nobody was there.
 */
export const botRepeat = sqliteTable(
  "bot_repeat",
  {
    botId: text("bot_id").notNull(),
    turn: text("turn").notNull(),
    session: text("session"),
    tool: text("tool").notNull(),
    /** The call's arguments in short, with secrets hidden, as its action record has them. */
    summary: text("summary").notNull(),
    /** How often the Bot made the call before Hermes refused it, and how often it was refused. */
    tries: integer("tries").notNull(),
    refusals: integer("refusals").notNull(),
    /** The routine or card the turn ran for; null for a person's conversation. */
    kind: text("kind", { enum: ["routine", "card"] }),
    workId: text("work_id"),
    told: integer("told", { mode: "boolean" }).default(false).notNull(),
    closedAt: integer("closed_at", { mode: "timestamp_ms" }),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.botId, table.turn] }),
    index("bot_repeat_at_idx").on(table.at),
  ],
);
