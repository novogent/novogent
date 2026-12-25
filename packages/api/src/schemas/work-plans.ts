import { z } from "zod";

import { botIdSchema } from "./bots";
import { goalIdSchema, goalTitleSchema } from "./goals";
import { cardIdSchema } from "./hub";

// Work handed over in parts, and kinds of work with fixed steps (ADR-024).

/** The most parts one plan has, and the most steps a kind of work has. */
export const PLAN_PARTS_MAX = 10;
export const KIND_STEPS_MAX = 8;
/** How often a Bot may send one earlier part back before a person has to look. */
export const PART_RETURNS_MAX = 3;

export const planIdSchema = z.string().regex(/^plan-[0-9a-f]{12}$/, "A plan id");
export const kindIdSchema = z.string().regex(/^kind-[0-9a-f]{12}$/, "A kind of work's id");

/**
 * Where a part stands: `next` waits for its Bot to start, `later` for an earlier part, `putOff` for
 * a date, `held` for whoever stopped the plan, `blocked` for an answer; `dropped` was put away
 * unfinished.
 */
export const PART_STATES = [
  "done",
  "running",
  "next",
  "later",
  "putOff",
  "held",
  "blocked",
  "failed",
  "dropped",
] as const;
export const partStateSchema = z.enum(PART_STATES);
export type PartState = z.infer<typeof partStateSchema>;

export const planPartSchema = z.object({
  cardId: cardIdSchema,
  /** Its place in the plan, from 1. */
  number: z.number().int().positive(),
  title: z.string(),
  /** The step's name, for the work of a kind. */
  step: z.string().nullable(),
  botId: botIdSchema.nullable(),
  state: partStateSchema,
  /** The parts it starts after, by their numbers. */
  after: z.array(z.number().int()),
  /** What came of it, or what it stands still for. */
  result: z.string().nullable(),
});
export type PlanPart = z.infer<typeof planPartSchema>;

export const workPlanSchema = z.object({
  id: planIdSchema,
  title: z.string(),
  /** The Bot that handed it over; null for a person, and for a Bot the reader may not see. */
  botId: botIdSchema.nullable(),
  /** The kind of work whose steps it takes. */
  kind: z.string().nullable(),
  /** The parts the reader may see. */
  parts: z.array(planPartSchema),
  hidden: z.number().int().nonnegative(),
});
export type WorkPlan = z.infer<typeof workPlanSchema>;

/** A plan after Stop or Resume; `left` counts the parts that did not take the change. */
export const changedPlanSchema = z.object({
  plan: workPlanSchema,
  changed: z.number().int().nonnegative(),
  left: z.number().int().nonnegative(),
});

export const kindStepSchema = z.object({
  name: z.string().trim().min(1).max(60),
  botId: botIdSchema,
  /** What this step does with what the one before it left. */
  instruction: z.string().trim().min(1).max(2000),
});

/** A kind of work as the change log records it. */
export const kindValuesSchema = z.object({
  title: goalTitleSchema,
  projectId: goalIdSchema.nullable(),
  steps: z.array(kindStepSchema).min(2).max(KIND_STEPS_MAX),
  archived: z.boolean(),
});
export type KindValues = z.infer<typeof kindValuesSchema>;

export const saveKindInputSchema = z.object({
  /** Left out for a new one. */
  id: kindIdSchema.optional(),
  title: kindValuesSchema.shape.title,
  projectId: goalIdSchema.nullable().default(null),
  steps: kindValuesSchema.shape.steps,
});
export type SaveKindInput = z.infer<typeof saveKindInputSchema>;

export const workKindSchema = z.object({
  id: kindIdSchema,
  title: z.string(),
  projectId: goalIdSchema.nullable(),
  /** The name of its project, while that is there. */
  project: z.string().nullable(),
  /** A step's Bot is null when the reader may not give it work. */
  steps: z.array(z.object({ ...kindStepSchema.shape, botId: botIdSchema.nullable() })),
  /** The reader may give every step's Bot work, and so start it. */
  startable: z.boolean(),
});
export type WorkKind = z.infer<typeof workKindSchema>;

export const startKindInputSchema = z.object({
  kindId: kindIdSchema,
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().max(8000).default(""),
});

export const returnPartInputSchema = z.object({
  /** The card the calling Bot works on. */
  id: cardIdSchema,
  /** The earlier part to do again; the one right before it when left out. */
  part: z.number().int().positive().optional(),
  reason: z.string().trim().min(1).max(4000),
});
