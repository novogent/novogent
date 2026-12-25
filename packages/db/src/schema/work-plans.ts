import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

import { user } from "./auth";

// Work handed over in parts, and the steps of a kind of work (ADR-024). Hermes keeps every part as a
// card and their order as links between cards; which cards belong together, who is told once at the
// end and what the steps of a kind of work are is kept here, because Hermes keeps none of it.

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

/** One step of a kind of work: who does it, and what they do with what the step before left. */
export interface KindStep {
  name: string;
  botId: string;
  instruction: string;
}

/** A kind of work that always takes the same steps. An archived one is hidden, not deleted. */
export const workKind = sqliteTable("work_kind", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  /** The project its work is for; null for any work. */
  projectId: text("project_id"),
  steps: text("steps", { mode: "json" }).$type<KindStep[]>().notNull(),
  archivedAt: integer("archived_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).default(now).notNull(),
});

/** Several cards handed over as one piece of work. */
export const workPlan = sqliteTable(
  "work_plan",
  {
    id: text("id").primaryKey(),
    /** Tells the same call, repeated after a lost answer, from a second plan. */
    key: text("key").unique(),
    title: text("title").notNull(),
    /** The Bot that handed it over, told once when every part has stopped; null for a person. */
    botId: text("bot_id"),
    /** The chat it was handed over in; null for the Bot's own Bot Chat. */
    topic: text("topic"),
    /** The person it runs for. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    kindId: text("kind_id"),
    /** How each part stood when the giver was last told; another round differs from it. */
    told: text("told", { mode: "json" }).$type<string[]>(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("work_plan_bot_idx").on(table.botId, table.title, table.createdAt)],
);

/** One card of a plan. */
export const planPart = sqliteTable(
  "plan_part",
  {
    cardId: text("card_id").primaryKey(),
    planId: text("plan_id")
      .notNull()
      .references(() => workPlan.id, { onDelete: "cascade" }),
    /** Its place in the plan, from 1. */
    number: integer("number").notNull(),
    /** The step's name, for the work of a kind. */
    step: text("step"),
    /** Set while Stop holds it, with the date it was put off to before, if any (ms). */
    held: text("held", { mode: "json" }).$type<{ until: number | null }>(),
  },
  (table) => [index("plan_part_plan_idx").on(table.planId, table.number)],
);

/** What one press on a Bot's comment does. */
export type CardChoice =
  | { do: "done" }
  | { do: "start" }
  | { do: "cancel" }
  | { do: "give"; botId: string }
  | { do: "later"; until: number }
  | { do: "pauseRoutine" | "resumeRoutine"; botId: string; routineId: string };

/** The card before a press, for the way back; null for a routine, which its opposite undoes. */
export type ChoiceUndo = {
  id: string;
  mark: string;
  was: { status: string; botId: string | null; until: number | null };
}[];

/** The choices a Bot put under its comment on a card, and the one a person pressed. */
export const cardChoice = sqliteTable(
  "card_choice",
  {
    id: text("id").primaryKey(),
    cardId: text("card_id").notNull(),
    botId: text("bot_id").notNull(),
    /** When the board wrote the comment they stand under (ms). */
    commentAt: integer("comment_at").notNull(),
    choices: text("choices", { mode: "json" }).$type<CardChoice[]>().notNull(),
    pressed: integer("pressed"),
    pressedBy: text("pressed_by").references(() => user.id, { onDelete: "set null" }),
    pressedAt: integer("pressed_at", { mode: "timestamp_ms" }),
    undo: text("undo", { mode: "json" }).$type<ChoiceUndo>(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).default(now).notNull(),
  },
  (table) => [index("card_choice_card_idx").on(table.cardId)],
);
