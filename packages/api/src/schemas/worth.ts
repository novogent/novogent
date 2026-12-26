import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { routineIdSchema } from "./routines.ts";
import { workLineSchema } from "./work-cost.ts";

// Work that costs and nobody uses (ADR-024): the short list "Worth a look" on the usage page.

/** The days a finding looks back, and those one left alone stays away. */
export const WORTH_DAYS = 30;
/** Quiet runs in a row that make a routine worth a look. */
export const WORTH_QUIET_RUNS = 20;

export const worthItemSchema = z.object({
  id: z.string(),
  /**
   * `quiet`: a routine found nothing `count` times in a row. `failing`: its last `count` runs failed.
   * `unopened`: nobody opened a result of its `count` runs. `unusedBot`: nobody wrote to the Bot.
   */
  kind: z.enum(["quiet", "failing", "unopened", "unusedBot"]),
  botId: botIdSchema,
  /** The routine it is about; null for a Bot. */
  routine: z.object({ id: routineIdSchema, name: z.string() }).nullable(),
  count: z.number().int().nonnegative(),
  /** What the runs it counts cost. */
  cost: workLineSchema,
  /** The routines a pause would stop. */
  pauses: z.array(routineIdSchema),
});
export type WorthItem = z.infer<typeof worthItemSchema>;

export const leaveWorthInputSchema = z.object({
  id: z.string().min(1).max(400),
  /** False brings a finding back that was left alone. */
  leave: z.boolean(),
});

/** What a person says a routine is worth, and how many of its results were opened lately. */
export const routineWorthSchema = z.object({
  /** It never stands in "Worth a look", however quiet it is. */
  needed: z.boolean(),
  /** How long its job takes a person by hand, as they estimate it. */
  byHandMinutes: z.number().int().positive().nullable(),
  /** Runs of the last 30 days whose result somebody opened. */
  opened: z.number().int().nonnegative(),
});
export type RoutineWorth = z.infer<typeof routineWorthSchema>;

/** A working day by hand is the longest a routine's job is taken for. */
export const BY_HAND_MAX = 24 * 60;
export const setRoutineWorthSchema = z.object({
  botId: botIdSchema,
  routineId: routineIdSchema,
  needed: z.boolean().optional(),
  byHandMinutes: z.number().int().min(1).max(BY_HAND_MAX).nullable().optional(),
});
