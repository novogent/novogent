import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// The company layer's own records (ADR-024). Hermes keeps the work (Kanban, cron, sessions,
// usage); these tables keep the company's policy, its decisions and the audit log that makes every
// company-layer change reversible (ADR-004). Company records refer to Bots by stable ID.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** Who did something: a person (user id), a Bot (company ID) or the server itself. */
export const ACTOR_KINDS = ["person", "bot", "system"] as const;

/** A closed-list topic: built in (`text` empty, worded by its id) or the company's own words. */
export interface ClosedListItem {
  id: string;
  text: string | null;
  on: boolean;
}

/**
 * What a Bot decides and does alone (level 1) and what it decides and records (level 2), in the
 * company's words; empty keeps Novogent's wording. Level 3, a person's, is the closed list.
 */
export interface DecisionLevels {
  act: string | null;
  record: string | null;
}

/** Hermes's approval modes for dangerous commands (`approvals.mode` in a profile's config). */
const APPROVAL_MODES = ["off", "smart", "manual"] as const;

/** When a Bot gives its view of a person's approach: when asked, when it changes the result, or always. */
const ADVICE_LEVELS = ["asked", "matters", "always"] as const;

/**
 * The company's operating policy (plan 5.4), one row with the id `company`; a missing row means the
 * defaults. Every Bot reads it in its system prompt through Novogent's Hermes plugin.
 */
export const operatingPolicy = sqliteTable("operating_policy", {
  id: text("id").primaryKey(),
  levels: text("levels", { mode: "json" }).$type<DecisionLevels>().notNull(),
  /** What a Bot may spend on one decision without a person, in US cents (Hermes counts dollars). */
  spendLimitCents: integer("spend_limit_cents").notNull(),
  closedList: text("closed_list", { mode: "json" }).$type<ClosedListItem[]>().notNull(),
  /** Written to every Bot's Hermes setting when it changes, and to each Bot Novogent makes. */
  approvalMode: text("approval_mode", { enum: APPROVAL_MODES }).notNull(),
  /** A Bot's message to someone outside the company waits as a draft a person sends or cancels. */
  holdSends: integer("hold_sends", { mode: "boolean" }).notNull().default(false),
  /** A send with a link, address or number its Bot has not read is held back once, to look again. */
  checkSends: integer("check_sends", { mode: "boolean" }).notNull().default(false),
  /** The percent of every subscription Bots leave unused; with 0 they may use all of it. */
  planReserve: integer("plan_reserve").notNull().default(0),
  /** Bots think only with services a plan covers, so no model call is billed on its own. */
  plansOnly: integer("plans_only", { mode: "boolean" }).notNull().default(false),
  /** Every Bot's Hermes takes file snapshots its chats restore from; written as approvalMode is. */
  fileSnapshots: integer("file_snapshots", { mode: "boolean" }).notNull().default(true),
  /** When a Bot says, unasked, that a person's approach has a better form; an error it always names. */
  advice: text("advice", { enum: ADVICE_LEVELS }).notNull().default("matters"),
  /** The Bot that runs the weekly and nightly reviews (plan 5.4's learning loop); none when null. */
  reviewBot: text("review_bot"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(now)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  updatedBy: text("updated_by"),
});

/**
 * Where Bots may work (ADR-031), one row with the id `company`; a missing row means `people`, no
 * rule. `one` keeps every Bot on its own computer. Apart from the operating policy, so that no
 * draft, template, plan or settings file that carries a policy can turn it on or off.
 */
export const workPlace = sqliteTable("work_place", {
  id: text("id").primaryKey(),
  value: text("value", { enum: ["people", "workspace", "one"] }).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  updatedBy: text("updated_by"),
});

/**
 * How the company looks in every app, one row with the id `company`: its name, its hue, one of the
 * Bot hues in packages/tokens, or a `#rrggbb` colour of the owner's own, which the apps show exactly
 * instead, and its logo, a small PNG, JPEG or WebP as a data URL (`pictureSchema` in packages/api).
 * With them the zone of its clock, which its weeks and new routines are on; null is the server's.
 * Only the owner changes it, and writing the old value again reverts it, so it has no audit entry.
 */
export const companyAppearance = sqliteTable("company_appearance", {
  id: text("id").primaryKey(),
  name: text("name"),
  hue: integer("hue").notNull(),
  colour: text("colour"),
  logo: text("logo"),
  timeZone: text("time_zone"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(now)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  updatedBy: text("updated_by"),
});

/** One option of an escalation or a draft, by a stable id the answer names. */
export interface DecisionOption {
  id: string;
  label: string;
}

/**
 * The money a decision spends or commits, as its Bot gave it: a sum, its ISO 4217 code and a few
 * words on what it covers.
 */
export interface DecisionAmount {
  value: number;
  currency: string;
  note?: string;
}

/**
 * Every decision in the company: a Bot's escalation that waits for a person, a decision a Bot made
 * itself, a held draft, a change of the operating policy, a reversal of an earlier one, a Bot's
 * request for a person to take its computer over for one step, a review of options a person
 * approves, changes or skips one by one, and a changed working rule its owner or lead has not seen
 * (`rule`). Precedent search reads this table. `data` carries what a
 * kind needs beyond the shared columns, such as a policy change's field and its values before and
 * after, who took a computer over, or a review's details and verdicts.
 */
export const decision = sqliteTable(
  "decision",
  {
    id: text("id").primaryKey(),
    kind: text("kind", {
      enum: ["escalation", "decision", "draft", "change", "reversal", "takeover", "review", "rule"],
    }).notNull(),
    /** Who recorded it. */
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
    actorId: text("actor_id"),
    /** The Bot it concerns, by company ID. */
    botId: text("bot_id"),
    /** The Kanban card it came from, when the work is a card. */
    cardId: text("card_id"),
    topic: text("topic"),
    /**
     * The person whose own conversation it came from. What the Bot wrote there is theirs, so nobody
     * else is shown it but an owner where only an owner may answer. Null for work and the company.
     * On a `rule`, whoever has to see it, when that is not the owners.
     */
    forUser: text("for_user"),
    sourceEvent: text("source_event"),
    /** The Bot's own words; empty when the server words it from `data` in each language. */
    title: text("title"),
    detail: text("detail"),
    /** Decision rights level 1 to 3 (plan 5.4), when a Bot classified it. */
    level: integer("level"),
    options: text("options", { mode: "json" }).$type<DecisionOption[]>(),
    recommendation: text("recommendation"),
    costOfWaiting: text("cost_of_waiting"),
    /** The money it spends or commits, when its Bot named any. */
    amount: text("amount", { mode: "json" }).$type<DecisionAmount>(),
    silenceDefault: text("silence_default"),
    deadline: integer("deadline", { mode: "timestamp_ms" }),
    data: text("data", { mode: "json" }).$type<Record<string, unknown>>(),
    status: text("status", { enum: ["pending", "settled"] }).notNull(),
    /** The option chosen, or the outcome a kind without options settles with. */
    choice: text("choice"),
    note: text("note"),
    settledByKind: text("settled_by_kind", { enum: ACTOR_KINDS }),
    settledBy: text("settled_by"),
    settledAt: integer("settled_at", { mode: "timestamp_ms" }),
    /** The decision this one reverses. */
    reverses: text("reverses"),
    /**
     * When the answer reached the Bot's work (its Bot Chat, and its card when there is one); empty
     * for a settled answer still to deliver, which the server delivers again after a restart.
     */
    deliveredAt: integer("delivered_at", { mode: "timestamp_ms" }),
    /** When whoever answers was last reminded that it waits; a `rule` and an `escalation`. */
    remindedAt: integer("reminded_at", { mode: "timestamp_ms" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    uniqueIndex("decision_source_idx").on(table.botId, table.sourceEvent),
    index("decision_status_idx").on(table.status, table.deadline),
    index("decision_delivery_idx").on(table.status, table.deliveredAt),
    // The history and what was decided lately run by when each decision was settled.
    index("decision_settled_idx").on(table.status, table.settledAt),
    index("decision_createdAt_idx").on(table.createdAt),
    index("decision_botId_idx").on(table.botId),
  ],
);

/**
 * One company-layer change: who made it, what it changed, and the value before and after, so it
 * can be undone. An undo is an entry of its own that names the entry it undoes; the undone entry
 * names it back, and only the latest change of a record can be undone.
 */
export const auditEntry = sqliteTable(
  "audit_entry",
  {
    id: text("id").primaryKey(),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
    actorId: text("actor_id"),
    /** The kind of record, such as `policy`, and its id. */
    subject: text("subject").notNull(),
    subjectId: text("subject_id").notNull(),
    before: text("before", { mode: "json" }).$type<unknown>(),
    after: text("after", { mode: "json" }).$type<unknown>(),
    undoes: text("undoes"),
    undoneBy: text("undone_by"),
    /**
     * The entry this one is a part of, when one change moved several records together (a team's
     * hand-over); the log shows the whole, and undoing it undoes its parts.
     */
    partOf: text("part_of"),
    /**
     * How many of the company's Bots a change that reaches their prompts (the operating policy)
     * reached once it was applied; null until then and for every other change.
     */
    reach: text("reach", { mode: "json" }).$type<{ reached: number; of: number }>(),
  },
  (table) => [
    index("audit_entry_subject_idx").on(table.subject, table.subjectId, table.at),
    index("audit_entry_at_idx").on(table.at),
    index("audit_entry_part_of_idx").on(table.partOf),
  ],
);
