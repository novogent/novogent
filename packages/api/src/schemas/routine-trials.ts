import { z } from "zod";

import { toolArgsSchema } from "./chat.ts";

/** Something a trial held: a message with its receiver and words, or a change by the tool it needs. */
export const heldCallSchema = z.object({
  kind: z.enum(["send", "change"]),
  tool: z.string(),
  args: toolArgsSchema.optional(),
  /** Who a message was for, and what it said. */
  to: z.string(),
  words: z.string(),
});
export type HeldCall = z.infer<typeof heldCallSchema>;

/** One run of a routine that reads as usual and neither sends nor changes anything. */
export const routineTrialSchema = z.object({
  status: z.enum(["running", "done", "failed"]),
  startedAt: z.number().nullable(),
  /** Runs that ended: two for a routine that reads its last report, once the trial is done. */
  runs: z.number().int(),
  twice: z.boolean(),
  output: z.string().nullable(),
  /** The Bot had nothing to report, so there is no output. */
  quiet: z.boolean(),
  /** Why it failed, in Hermes's words; empty when Hermes gave no reason. */
  reason: z.string().nullable(),
  held: z.array(heldCallSchema),
  /** The tools a trial does not run, such as commands and the browser. */
  untried: z.array(z.string()),
});
export type RoutineTrial = z.infer<typeof routineTrialSchema>;
