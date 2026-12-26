import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import {
  goalKindSchema,
  goalNumberSchema,
  goalRhythmSchema,
  goalStateSchema,
  goalTitleSchema,
  goalUnitSchema,
  sourceFileSchema,
  ACTOR_KINDS,
} from "./company.ts";
import { GOAL_ID_PATTERN } from "./goal-id.ts";
import { goalStandingSchema } from "./goal-state.ts";

export {
  goalNumberSchema,
  goalTitleSchema,
  goalUnitSchema,
  goalValuesSchema,
  projectValuesSchema,
  sourceFileSchema,
} from "./company.ts";
export type { GoalKind, GoalRhythm, GoalState, GoalValues, ProjectValues } from "./company.ts";

/** A goal's or project's id, as Bots name it in their tools. */
export const goalIdSchema = z.string().regex(GOAL_ID_PATTERN, "A goal or project id");

/**
 * A goal's value at a moment, and the file and the Bot it was read by. A Bot the reader may not see
 * has a null id, and its file is empty when it lies in that Bot's folder.
 */
export const measurementSchema = z.object({
  value: z.number(),
  unit: z.string(),
  sourceFile: z.string(),
  note: z.string().nullable(),
  by: z.object({ kind: z.enum(ACTOR_KINDS), id: z.string().nullable() }),
  at: z.number(),
});
export type Measurement = z.infer<typeof measurementSchema>;

/**
 * A Kanban card a Bot handed to another with `assign_work`. `status` is the card's on Hermes's
 * board now, empty when the board could not be read or no longer has the card.
 */
export const workItemSchema = z.object({
  cardId: z.string(),
  title: z.string(),
  assignee: botIdSchema,
  /** The Bot that handed it over; null when the reader may not see that Bot. */
  assignedBy: botIdSchema.nullable(),
  status: z.string().nullable(),
  at: z.number(),
});
export type WorkItem = z.infer<typeof workItemSchema>;

export const projectViewSchema = z.object({
  id: z.string(),
  title: z.string(),
  work: z.array(workItemSchema),
});
export type ProjectView = z.infer<typeof projectViewSchema>;

/** What a goal's number is measured against, as its sentence says it, and how it stands. */
export const goalAimSchema = z.object({
  target: z.number(),
  unit: z.string(),
  /** Which way is better; null while nobody said. */
  kind: goalKindSchema.nullable(),
  /** The upper end of a `between` goal, whose lower end is `target`. */
  targetTo: z.number().nullable(),
  /** The last day to reach it, on the company's clock. */
  dueDay: z.string().nullable(),
  /** Null while nobody said which way is better and no person gave a state. */
  standing: goalStandingSchema.nullable(),
});

/**
 * A goal as the Goals screen and the Hub read it: its target, the latest value of this week and
 * of last week (null when none was read), its recent values, and its projects with their work.
 */
export const goalViewSchema = goalAimSchema.extend({
  id: z.string(),
  title: z.string(),
  rhythm: goalRhythmSchema,
  /** The state a person gave it, with their note and name. */
  hand: z
    .object({
      state: goalStateSchema,
      note: z.string(),
      by: z.string().nullable(),
      at: z.number(),
    })
    .nullable(),
  sourceFile: z.string().nullable(),
  thisWeek: measurementSchema.nullable(),
  lastWeek: measurementSchema.nullable(),
  /** The latest values, newest first. */
  recent: z.array(measurementSchema),
  projects: z.array(projectViewSchema),
  /** Work linked to the goal and no project. */
  work: z.array(workItemSchema),
  updatedAt: z.number(),
});
export type GoalView = z.infer<typeof goalViewSchema>;

export const goalsStateSchema = z.object({
  goals: z.array(goalViewSchema),
  /** When this week began on the server's clock (Monday at midnight), for the labels. */
  weekStart: z.number(),
  /** Whether Hermes's board was read for the work's status. */
  boardRead: z.boolean(),
});
export type GoalsState = z.infer<typeof goalsStateSchema>;

/** Creates a goal, or changes the one `id` names; of a changed goal, a field left out stays. */
export const saveGoalInputSchema = z
  .object({
    id: goalIdSchema.optional(),
    title: goalTitleSchema,
    target: goalNumberSchema.describe("The number to compare with; 1 for a yesNo goal"),
    unit: goalUnitSchema,
    sourceFile: sourceFileSchema.nullable(),
    kind: goalKindSchema
      .nullable()
      .optional()
      .describe(
        "Which way is better: atLeast target, atMost target, between target and targetTo, or yesNo",
      ),
    targetTo: goalNumberSchema.nullable().optional().describe("The upper end of a between goal"),
    dueDay: z.iso.date().nullable().optional().describe("The last day to reach it"),
    rhythm: goalRhythmSchema.optional().describe("How often its number comes; week if left out"),
  })
  .refine(({ kind, target, targetTo }) => kind !== "between" || (targetTo ?? target) > target, {
    path: ["targetTo"],
    message: "A between goal needs a targetTo above its target",
  });
export type SaveGoalInput = z.infer<typeof saveGoalInputSchema>;

/** Gives a goal a state by hand with a note, or with null lets its number decide again. */
export const markGoalInputSchema = z
  .object({
    id: goalIdSchema,
    state: goalStateSchema.nullable(),
    note: z.string().trim().max(300).default(""),
  })
  .refine(({ state, note }) => state === null || note !== "", {
    path: ["note"],
    message: "Say why the goal stands so",
  });

/** Creates a project under a goal, or renames the one `id` names. */
export const saveProjectInputSchema = z.object({
  id: goalIdSchema.optional(),
  goalId: goalIdSchema,
  title: goalTitleSchema,
});
export type SaveProjectInput = z.infer<typeof saveProjectInputSchema>;
