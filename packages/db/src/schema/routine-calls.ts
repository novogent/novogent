import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * What became of an event that could start a routine: it started a run, joined one, did not match,
 * came twice, was refused, never reached Hermes, or came after the most runs of its hour.
 */
export const CALL_OUTCOMES = [
  "started",
  "joined",
  "skipped",
  "repeated",
  "refused",
  "undelivered",
  "limited",
] as const;

/** Why, for an outcome that started nothing. */
export const CALL_REASONS = [
  "event",
  "rule",
  "condition",
  "signature",
  "off",
  "busy",
  "form",
  "signIn",
  "unreadable",
] as const;

/** One condition on a call: the words a field, or the whole call, has, is or has not. */
export interface CallRule {
  field?: string | undefined;
  test: "has" | "is" | "not";
  values: string[];
}

/**
 * The newest calls of each routine's webhook, so a person sees why one started nothing. It never
 * holds a word of a call: `event` is the kind the service names, `rule` the owner's own condition.
 */
export const routineCall = sqliteTable(
  "routine_call",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    botId: text("bot_id").notNull(),
    routineId: text("routine_id").notNull(),
    event: text("event"),
    outcome: text("outcome", { enum: CALL_OUTCOMES }).notNull(),
    reason: text("reason", { enum: CALL_REASONS }),
    rule: text("rule", { mode: "json" }).$type<CallRule>(),
    /** A call an owner sent from the routine's page. */
    trial: integer("trial", { mode: "boolean" }).default(false).notNull(),
    /** Equal calls in a row that started nothing are one row, so a flood cannot push the rest out. */
    times: integer("times").default(1).notNull(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("routine_call_routine_idx").on(table.botId, table.routineId, table.id)],
);
