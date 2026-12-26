import { z } from "zod";

import { serviceIdSchema } from "./service-id.ts";

// What an owner pays each month for a plan (ADR-024). It stands beside the spend and counts in no
// budget, because a plan costs the same however much of it Bots use.

export const planPriceSchema = z.object({
  service: serviceIdSchema,
  /** The service's name when the price was set, which stays once it is disconnected. */
  name: z.string().trim().min(1).max(80),
  /** Each month, in hundredths of `currency`. */
  amount: z.number().int().positive().max(100_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/),
});
export type PlanPrice = z.infer<typeof planPriceSchema>;

export const planPricesSchema = z.array(planPriceSchema);

export const setPlanPriceSchema = z.object({
  service: serviceIdSchema,
  /** Null takes the price away. */
  price: planPriceSchema.omit({ service: true }).nullable(),
});
