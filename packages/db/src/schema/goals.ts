import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

import { ACTOR_KINDS } from "./company";

/** What makes a goal's number good: at least it, at most it, between two, or a plain yes. */
export const GOAL_KINDS = ["atLeast", "atMost", "between", "yesNo"] as const;
/** How often a goal's number is expected; one that is older is marked old. */
export const GOAL_RHYTHMS = ["day", "week", "month"] as const;
export const GOAL_STATES = ["onTrack", "atRisk", "behind"] as const;

/** A state a person gave a goal by hand, in place of the one its number says. */
export interface GoalHand {
  state: (typeof GOAL_STATES)[number];
  note: string;
  /** The account that gave it, and when (ms). */
  by: string | null;
  at: number;
}

// Goals and projects (ADR-024): what the company works toward. Hermes keeps the work itself as
// Kanban cards; a card a Bot hands over with `assign_work` is linked to its goal and project here.
// Hermes's own projects are folder workspaces for its desktop app, not a company's projects.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** When a goal or project was archived, made and last changed; fresh builders for each table. */
const lifetime = () => ({
  archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .default(now)
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

/**
 * A company goal: a number in its unit, which way of it is good, and the working-folder file it is
 * read from. An archived goal keeps its measurements and the work linked to it. Every change is an
 * audit entry.
 */
export const goal = sqliteTable(
  "goal",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    target: real("target").notNull(),
    /** The words the number is counted in, as people typed them: `USD`, `customers`, `%`. */
    unit: text("unit").notNull(),
    /** A path in the company's working folder, such as `finance/revenue.md`. */
    sourceFile: text("source_file"),
    /** Empty until somebody says which way is better: such a goal has no state. */
    kind: text("kind", { enum: GOAL_KINDS }),
    /** The upper end of a `between` goal, whose lower end is `target`. */
    targetTo: real("target_to"),
    /** The last day to reach it, `2027-03-31`, on the company's clock. */
    dueDay: text("due_day"),
    rhythm: text("rhythm", { enum: GOAL_RHYTHMS }).default("week").notNull(),
    hand: text("hand", { mode: "json" }).$type<GoalHand>(),
    /** When a Bot was told to ask which way is better, which happens once. */
    kindAskedAt: integer("kind_asked_at", { mode: "timestamp_ms" }),
    ...lifetime(),
  },
  (table) => [index("goal_archivedAt_idx").on(table.archivedAt)],
);

/** A project under a goal: the step between the goal and the cards that do the work. */
export const project = sqliteTable(
  "project",
  {
    id: text("id").primaryKey(),
    goalId: text("goal_id").notNull(),
    title: text("title").notNull(),
    ...lifetime(),
  },
  (table) => [index("project_goalId_idx").on(table.goalId)],
);

/**
 * A goal's value at a moment, as a Bot read it with `report_metric` from a file in the working
 * folder. Measurements are only added; the goal's unit is kept as it was when the value was read.
 */
export const goalMeasurement = sqliteTable(
  "goal_measurement",
  {
    id: text("id").primaryKey(),
    goalId: text("goal_id").notNull(),
    value: real("value").notNull(),
    unit: text("unit").notNull(),
    sourceFile: text("source_file").notNull(),
    note: text("note"),
    actorKind: text("actor_kind", { enum: ACTOR_KINDS }).notNull(),
    actorId: text("actor_id"),
    at: integer("at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("goal_measurement_goal_idx").on(table.goalId, table.at)],
);

/**
 * A Kanban card one Bot handed to another with `assign_work`, and the goal and project it serves
 * (empty when the work serves none yet). The card itself stays in Hermes; its title is kept for a
 * board that cannot be read.
 */
export const workLink = sqliteTable(
  "work_link",
  {
    cardId: text("card_id").primaryKey(),
    goalId: text("goal_id"),
    projectId: text("project_id"),
    title: text("title").notNull(),
    /** The Bot the card is for, and the Bot that handed it over, by company ID. */
    assignee: text("assignee").notNull(),
    assignedBy: text("assigned_by").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [
    index("work_link_goalId_idx").on(table.goalId),
    index("work_link_projectId_idx").on(table.projectId),
  ],
);

export interface CardLocation {
  installationId: string;
  cardId: string;
}

/** The destination stays unassigned until the source can no longer run it. */
export interface CardHandoff {
  operation: string;
  botId: string;
  installationId: string;
  status: string;
  stagedId: string | null;
}

/** One logical card, even when a new dispatcher takes responsibility for it. */
export const boardRoute = sqliteTable(
  "board_route",
  {
    id: text("id").primaryKey(),
    installationId: text("installation_id").notNull(),
    cardId: text("card_id").notNull(),
    previous: text("previous", { mode: "json" }).$type<CardLocation[]>().default([]).notNull(),
    handoff: text("handoff", { mode: "json" }).$type<CardHandoff>(),
    /** The Bot a person took the card off, while no Bot holds it: who may see it stays the same. */
    leftBy: text("left_by"),
    revision: integer("revision").default(0).notNull(),
  },
  (table) => [uniqueIndex("board_route_card_idx").on(table.installationId, table.cardId)],
);
