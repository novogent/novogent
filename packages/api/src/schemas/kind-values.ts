import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { GOAL_ID_PATTERN } from "./goal-id.ts";

/** The most steps a kind of work has. */
export const KIND_STEPS_MAX = 8;

const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((text) => !/[\r\n]/.test(text), "One line");

export const kindStepSchema = z.object({
  name: line(60),
  botId: botIdSchema,
  /** What this step does with what the one before it left. */
  instruction: z.string().trim().min(1).max(2000),
});

/** A kind of work as the change log records it. */
export const kindValuesSchema = z.object({
  title: line(120),
  projectId: z.string().regex(GOAL_ID_PATTERN).nullable(),
  steps: z.array(kindStepSchema).min(2).max(KIND_STEPS_MAX),
  archived: z.boolean(),
});
export type KindValues = z.infer<typeof kindValuesSchema>;
