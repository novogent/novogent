import { z } from "zod";

/** How a plan ended, on the turn that tells the Bot which handed it over. */
export const planEndSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string(),
  done: z.number().int().nonnegative(),
  total: z.number().int().positive(),
});
export type PlanEnd = z.infer<typeof planEndSchema>;
