import { z } from "zod";

import { budgetScopeSchema } from "./budget.ts";
import { autonomyLevelSchema } from "./company.ts";

export { AUTONOMY_LEVELS, type AutonomyLevel } from "./company.ts";

/** Whose level: one Bot's, a team's by its lead, or the company's (both null), as budgets name it. */
export const autonomyScopeSchema = budgetScopeSchema;
export type AutonomyScope = z.infer<typeof autonomyScopeSchema>;

export const autonomySchema = z.object({
  /** The level set for it; null where it goes by what stands above it. */
  own: autonomyLevelSchema.nullable(),
  /** What holds without a level of its own. */
  inherited: autonomyLevelSchema,
});
export type Autonomy = z.infer<typeof autonomySchema>;

export const setAutonomyInputSchema = z.object({
  scope: autonomyScopeSchema,
  /** Null lets it go by what stands above it. */
  level: autonomyLevelSchema.nullable(),
});
