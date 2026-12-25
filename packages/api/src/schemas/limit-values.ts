import { z } from "zod";

/** Most starts or tokens a limit takes; no plan gives more in a week. */
const LIMIT_MAX = 1_000_000_000_000;

export const limitAmountSchema = z.number().int().min(1).max(LIMIT_MAX);
export const limitPeriodSchema = z.enum(["day", "week"]);
export type LimitPeriod = z.infer<typeof limitPeriodSchema>;

/** A work limit's values as the change log records them before and after a change. */
export const workLimitValuesSchema = z.object({
  /** Starts or tokens; null for a limit on starts that is turned off. */
  amount: limitAmountSchema.nullable(),
  period: limitPeriodSchema,
  /** What somebody allowed on top, until `extraUntil`. */
  extra: z.number().int().nonnegative(),
  extraUntil: z.number().nullable(),
});
export type WorkLimitValues = z.infer<typeof workLimitValuesSchema>;
