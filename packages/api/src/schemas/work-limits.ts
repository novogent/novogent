import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { memberKeySchema } from "./company.ts";
import { limitAmountSchema, limitPeriodSchema } from "./limit-values.ts";

// Limits on work rather than on money (ADR-024): how often work starts without a person, and how
// much a Bot, a team or the workspace uses in a day or a week. They hold on a plan too, whose use
// costs nothing in Hermes's accounts and so counts in no budget.

/**
 * Starts without a person in 24 hours while no owner chose a number. A routine every five minutes
 * makes 288 of them, so the figure leaves room for one and still ends a loop within hours.
 */
export const DEFAULT_STARTS = 500;

/** The work that used most of a limit; `id` and `name` only for whoever may open it. */
const topWorkSchema = z.object({
  kind: z.enum(["routine", "card"]),
  botId: botIdSchema,
  id: z.string().nullable(),
  name: z.string().nullable(),
  /** Starts, or tokens. */
  used: z.number().int().nonnegative(),
});

const standingSchema = z.object({
  used: z.number().int().nonnegative(),
  /** What a person allowed on top for now. */
  extra: z.number().int().nonnegative(),
  /** Unattended work waits since then; null while it may start. */
  reachedAt: z.number().nullable(),
  /** When it starts again by itself; null while nothing waits. */
  until: z.number().nullable(),
  /** Named once the limit is reached. */
  top: topWorkSchema.nullable(),
});

export const workLimitsSchema = z.object({
  /** Routine runs, card runs and questions from other Bots in the last 24 hours, workspace-wide. */
  starts: standingSchema.extend({
    /** Null when the limit is turned off. */
    amount: limitAmountSchema.nullable(),
  }),
  /** Tokens in a day or a week; at most one for each Bot, team and the workspace. */
  uses: z.array(
    standingSchema.extend({
      botId: botIdSchema.nullable(),
      team: memberKeySchema.nullable(),
      amount: limitAmountSchema,
      period: limitPeriodSchema,
    }),
  ),
  /** Tokens each Bot uses on a usual day; a Bot without a whole day on record is left out. */
  usual: z.array(z.object({ botId: botIdSchema, tokens: z.number().int().nonnegative() })),
  /** Bots whose use could not be read, so a limit on use counts too little of them. */
  unread: z.array(botIdSchema),
});
export type WorkLimits = z.infer<typeof workLimitsSchema>;
export type WorkLimitStanding = z.infer<typeof standingSchema>;

/** Which limit: the one on starts, or the use of a Bot, a team or, with both null, the workspace. */
const scope = {
  of: z.enum(["starts", "use"]),
  botId: botIdSchema.nullable().default(null),
  team: memberKeySchema.nullable().default(null),
};
const oneScope = (value: { of: string; botId: string | null; team: string | null }) =>
  value.of === "starts"
    ? value.botId === null && value.team === null
    : value.botId === null || value.team === null;
const ONE_SCOPE = {
  message:
    "The limit on starts is the workspace's; one on use is one Bot's or one team's, not both",
};

export const limitScopeSchema = z.object(scope).refine(oneScope, ONE_SCOPE);
export type LimitScope = z.infer<typeof limitScopeSchema>;

/** Sets a limit; `amount` null turns the one on starts off and removes one on use. */
export const setLimitInputSchema = z
  .object({
    ...scope,
    /** Starts in 24 hours, or new tokens in the period. */
    amount: limitAmountSchema.nullable(),
    period: limitPeriodSchema.default("day"),
  })
  .refine(oneScope, ONE_SCOPE);
export type SetLimitInput = z.input<typeof setLimitInputSchema>;
