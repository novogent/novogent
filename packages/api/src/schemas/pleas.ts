import { z } from "zod";

import { botIdSchema } from "./bots.ts";

/** People who ask the owners to let a stopped Bot work again; `botId` null for a paused workspace. */
export const workPleaSchema = z.object({
  botId: botIdSchema.nullable(),
  /** When the first of them asked. */
  since: z.number(),
  people: z.array(z.object({ id: z.string(), name: z.string() })),
});
export type WorkPlea = z.infer<typeof workPleaSchema>;

/** The routines whose time passed while their Bot was stopped, which no Bot makes up for. */
export const missedRoutinesSchema = z.object({
  botId: botIdSchema,
  routines: z.array(z.object({ id: z.string(), name: z.string(), dueAt: z.number() })),
});
export type MissedRoutines = z.infer<typeof missedRoutinesSchema>;

export const leaveMissedSchema = z.object({
  botId: botIdSchema,
  /** One routine; all of the Bot's when left out. */
  routineId: z.string().min(1).max(256).optional(),
});
