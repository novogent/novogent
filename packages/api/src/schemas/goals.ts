import { z } from "zod";

import { botIdSchema } from "./bots";
import {
  goalNumberSchema,
  goalTitleSchema,
  goalUnitSchema,
  sourceFileSchema,
  ACTOR_KINDS,
} from "./company";
import { GOAL_ID_PATTERN } from "./goal-id.ts";

export {
  goalNumberSchema,
  goalTitleSchema,
  goalUnitSchema,
  goalValuesSchema,
  projectValuesSchema,
  sourceFileSchema,
} from "./company";
export type { GoalValues, ProjectValues } from "./company";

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

/**
 * A goal as the Goals screen and the Hub read it: its target, the latest value of this week and
 * of last week (null when none was read), its recent values, and its projects with their work.
 */
export const goalViewSchema = z.object({
  id: z.string(),
  title: z.string(),
  target: z.number(),
  unit: z.string(),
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

/** Creates a goal, or changes the one `id` names. */
export const saveGoalInputSchema = z.object({
  id: goalIdSchema.optional(),
  title: goalTitleSchema,
  target: goalNumberSchema,
  unit: goalUnitSchema,
  sourceFile: sourceFileSchema.nullable(),
});
export type SaveGoalInput = z.infer<typeof saveGoalInputSchema>;

/** Creates a project under a goal, or renames the one `id` names. */
export const saveProjectInputSchema = z.object({
  id: goalIdSchema.optional(),
  goalId: goalIdSchema,
  title: goalTitleSchema,
});
export type SaveProjectInput = z.infer<typeof saveProjectInputSchema>;
