import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { ACTOR_KINDS } from "./company";

// Budgets (ADR-024): the company's rules and what happened under them. Spend itself stays in
// Hermes's accounting; Novogent keeps two readings per Bot to tell a month's share of a
// session that runs for weeks, and the closed month's spend once the month turns.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/**
 * The company budget's rule id. A Bot's rule is `bot:<botId>`
 * and a team's is `team:<member key>`.
 */
export const COMPANY_BUDGET = "company";

/**
 * A monthly budget in US cents (Hermes counts dollars): the company's, one Bot's, or a team's. At
 * `warnPercent` of the limit people are told; at the limit the Bot stops, a team budget stops every
 * Bot in the team and a company budget every Bot. Every change is an audit entry with its undo.
 */
export const budgetRule = sqliteTable("budget_rule", {
  id: text("id").primaryKey(),
  /** The Bot it limits, by company ID; empty for the company's budget and a team's. */
  botId: text("bot_id"),
  /**
   * The organization member whose team it limits (`person:<user id>` or `bot:<botId>`): every Bot
   * that reports to them at any depth as the chart stands, and the member itself when a Bot.
   */
  team: text("team"),
  limitCents: integer("limit_cents").notNull(),
  warnPercent: integer("warn_percent").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(now)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  updatedBy: text("updated_by"),
});

/** Each company pause or resume is one decision. A home's sentinel only confirms its delivery. */
export const companyPauseEvent = sqliteTable("company_pause_event", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  paused: integer("paused", { mode: "boolean" }).notNull(),
  actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
  actorId: text("actor_id"),
  at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/** The rule id of the stops the operating policy's plan reserve makes; no `budget_rule` row has it. */
export const PLAN_RESERVE = "plan";

/** A subscription as it stood when it stopped a Bot; `left` and `keep` are percents. */
export interface PlanStop {
  service: string;
  name: string;
  left: number;
  keep: number;
  /** When its tightest window starts again, in milliseconds; null when the service does not say. */
  resetsAt: number | null;
}

/** What a budget event did: told people, stopped a Bot, or let it run again. */
export const BUDGET_EVENT_KINDS = ["warned", "stopped", "resumed", "lifted"] as const;

/**
 * One thing that happened under a budget in a month. `stopped` names the Bot it stopped and what
 * the stop parked or paused, so lifting it releases exactly those; `resumed` is a person letting a
 * stopped Bot run for the rest of the month; `lifted` ends a stop because the limit rose or the
 * month turned. A company or team budget's stop is one `stopped` row per Bot.
 */
export const budgetEvent = sqliteTable(
  "budget_event",
  {
    id: text("id").primaryKey(),
    ruleId: text("rule_id").notNull(),
    botId: text("bot_id"),
    /** The local month it belongs to, `2026-12`. */
    month: text("month").notNull(),
    kind: text("kind", { enum: BUDGET_EVENT_KINDS }).notNull(),
    spentCents: integer("spent_cents").notNull(),
    limitCents: integer("limit_cents").notNull(),
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
    actorId: text("actor_id"),
    /**
     * A stop holds these cards and routines. A lift keeps them until its home acknowledges release.
     * `plan` is the subscription a `PLAN_RESERVE` stop came from; its amounts in cents are 0.
     */
    data: text("data", { mode: "json" }).$type<{
      cards?: string[];
      routines?: string[];
      plan?: PlanStop;
    }>(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    index("budget_event_rule_idx").on(table.ruleId, table.month, table.at),
    index("budget_event_bot_idx").on(table.botId, table.at),
  ],
);

/**
 * A Bot's usage as one reading holds it: dollars per day a session started and per model, the
 * calls per model service and model Hermes billed at nothing (a plan or a model with no price),
 * and the dollars of Hermes's auxiliary calls, which no day includes.
 */
export interface StoredUsage {
  at: number;
  byDay: Record<string, number>;
  byModel: Record<string, number>;
  unpriced: Record<string, Record<string, number>>;
  auxiliary: number;
}

/** A closed month's spend: dollars in all and per model, and the models billed at nothing. */
export interface StoredSpend {
  total: number;
  byModel: Record<string, number>;
  unpriced: { model: string; service: string }[];
}

/**
 * The two readings of a Bot's usage a month's spend needs: the last one before `month` began and
 * the latest. One row per Bot; the latest becomes the baseline when the month turns, and the month
 * that closed keeps its spend in `previous`, since the turn replaces the readings that measured it.
 */
export const budgetReading = sqliteTable("budget_reading", {
  botId: text("bot_id").primaryKey(),
  month: text("month").notNull(),
  baseline: text("baseline", { mode: "json" }).$type<StoredUsage>().notNull(),
  latest: text("latest", { mode: "json" }).$type<StoredUsage>().notNull(),
  previous: text("previous", { mode: "json" }).$type<{ month: string; spend: StoredSpend }>(),
});
