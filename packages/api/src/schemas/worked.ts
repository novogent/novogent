import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { costlyWorkSchema } from "./work-cost.ts";

/** How far back "Who worked when" looks: the last day or the last week. */
export const WORKED_DAYS = [1, 7] as const;
export const workedInputSchema = z.object({
  days: z.union([z.literal(1), z.literal(7)]).default(1),
});
export type WorkedDays = z.infer<typeof workedInputSchema>["days"];

/** A stretch one Bot worked, named only for whoever may open what it was for. */
export const workedSchema = costlyWorkSchema.pick({ id: true, name: true, review: true }).extend({
  /** One for each stretch, the same as long as it goes on. */
  key: z.string(),
  /** `busy`: the Bot worked on something the caller may not open, and nothing more is said. */
  kind: z.enum(["chat", "topic", "routine", "card", "group", "busy"]),
  state: z.enum(["open", "gone"]),
  /** Epoch milliseconds, within the period. */
  from: z.number(),
  to: z.number(),
  /** Runs of the same work so close together that they show as one stretch. */
  runs: z.number().int().positive(),
});
export type Worked = z.infer<typeof workedSchema>;

export const whoWorkedSchema = z.object({
  since: z.number(),
  until: z.number(),
  /** The Bots that worked, each with its stretches from the oldest on. */
  bots: z.array(z.object({ botId: botIdSchema, work: z.array(workedSchema) })),
  /** Bots whose work could not be read now, so some of it may be missing. */
  missing: z.array(botIdSchema),
});
export type WhoWorked = z.infer<typeof whoWorkedSchema>;
