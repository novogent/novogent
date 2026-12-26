import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { budgetLimitSchema, memberKeySchema, warnPercentSchema } from "./company.ts";

export { budgetLimitSchema, budgetValuesSchema, warnPercentSchema } from "./company.ts";
export type { BudgetValues } from "./company.ts";

/**
 * Whose budget: one Bot's (`botId`), a team's (`team`, the organization member whose Bots it
 * limits, every Bot reporting to them at any depth and the member itself when a Bot), or the
 * company's (both null).
 */
const scope = { botId: botIdSchema.nullable(), team: memberKeySchema.nullable() };
const oneScope = (value: { botId: string | null; team: string | null }) =>
  value.botId === null || value.team === null;
const ONE_SCOPE = { message: "A budget is one Bot's or one team's, not both" };

export const budgetScopeSchema = z.object(scope).refine(oneScope, ONE_SCOPE);
export type BudgetScope = z.infer<typeof budgetScopeSchema>;

/** A monthly budget's limit: the company's, one Bot's or a team's. */
const budgetLimitRuleSchema = z.object({
  ...scope,
  limitCents: budgetLimitSchema,
  warnPercent: warnPercentSchema,
});

/** A monthly budget as it stands, with when it last changed. */
export const budgetRuleSchema = budgetLimitRuleSchema.extend({ updatedAt: z.number() });
export type BudgetRule = z.infer<typeof budgetRuleSchema>;

/**
 * What stops a Bot: its own budget, a team's it belongs to, the pause of such a team, the company's
 * budget, or `plan`, the share of its subscription the operating policy keeps back.
 */
export const budgetStopperSchema = z.enum(["bot", "team", "teamPause", "company", "plan"]);
export type BudgetStopper = z.infer<typeof budgetStopperSchema>;

/** One Bot's spend this month, in US dollars as Hermes counts them. */
export const botSpendSchema = z.object({
  botId: botIdSchema,
  spent: z.number().nonnegative(),
  byModel: z.array(z.object({ model: z.string(), spent: z.number().nonnegative() })),
  /**
   * Models it ran this month that Hermes bills at nothing, each with the service Hermes billed it
   * to (a named service's id, as the accounts list it, but `custom` for a custom endpoint; empty
   * when Hermes named none): a plan such as `openai-codex` that includes them, whose own allowance
   * measures that use, or a model with no price. Their use is in no total, so no dollar budget
   * measures or stops it.
   */
  unpriced: z.array(z.object({ model: z.string(), service: z.string() })),
  /** The part of `spent` its tools that bill per use made, at an owner's prices; absent at none. */
  tools: z.number().nonnegative().optional(),
  /**
   * Which budget stops it now, or none. Its own names the stop first, then a team's, then the
   * company's, since the narrowest budget is the one to raise.
   */
  stoppedBy: budgetStopperSchema.nullable(),
  /** The team whose budget or pause stops it, when `stoppedBy` is `team` or `teamPause`. */
  stopTeam: memberKeySchema.nullable(),
  /** The subscription that stops it, when `stoppedBy` is `plan`, as it stood then, in percents. */
  stopPlan: z
    .object({
      name: z.string(),
      left: z.number(),
      keep: z.number(),
      resetsAt: z.number().nullable(),
    })
    .nullable(),
});
export type BotSpend = z.infer<typeof botSpendSchema>;

/**
 * A team as budgets count it: an organization member with at least one Bot reporting to them at
 * any depth, those Bots (and the member when a Bot) and what they spent this month. A team budget
 * whose member leads no Bots now is listed too, with none, so it can be changed or removed.
 */
export const budgetTeamSchema = z.object({
  lead: memberKeySchema,
  /** The member's name: a person's account name or the Bot's roster name. */
  name: z.string(),
  bots: z.array(botIdSchema),
  spent: z.number().nonnegative(),
});
export type BudgetTeam = z.infer<typeof budgetTeamSchema>;

/** One month's spend under its budgets: what the Budget screen shows for a month. */
const budgetMonthSchema = z.object({
  /** The local month, `2026-12`. */
  month: z.string(),
  rules: z.array(budgetLimitRuleSchema),
  bots: z.array(botSpendSchema),
  teams: z.array(budgetTeamSchema),
  memorySpent: z.number().nonnegative(),
  appsSpent: z.number().nonnegative(),
  spent: z.number().nonnegative(),
  /** The budgets that told people they neared their limit in the month. */
  warned: z.array(z.object(scope)),
});
export type BudgetMonth = z.infer<typeof budgetMonthSchema>;

/** The company's decision. Delivery to each home is measured independently. */
export const companyPauseSchema = z.object({
  since: z.number().nullable(),
  by: z.object({ kind: z.enum(["person", "bot"]), id: z.string(), name: z.string() }).nullable(),
});
export type CompanyPause = z.infer<typeof companyPauseSchema>;

/** The Budget screen: this month's spend, the budgets and the stops in force. */
export const budgetStateSchema = budgetMonthSchema.extend({
  /** No current reading. Retain the last verified spend for this month. */
  missing: z.array(botIdSchema),
  delivery: z.array(
    z.object({
      botId: botIdSchema,
      action: z.enum(["stop", "resume"]),
      status: z.enum(["pending", "applied", "failed"]),
      workEnded: z.boolean().nullable(),
    }),
  ),
  pauseDelivery: z.object({
    total: z.int().nonnegative(),
    confirmed: z.int().nonnegative(),
    pending: z.int().nonnegative(),
    failed: z.int().nonnegative(),
    independent: z.int().nonnegative(),
  }),
  paused: companyPauseSchema.nullable(),
  /** The teams an owner paused, by their lead, the first paused first. */
  pausedTeams: z.array(z.object({ team: memberKeySchema, since: z.number() })),
  rules: z.array(budgetRuleSchema),
  /** Whether the signed-in person may change budgets and resume Bots (the superadmin). */
  canEdit: z.boolean(),
  /**
   * The month before, closed: each Bot's spend in it, the budgets as they stood when it ended
   * (`stoppedBy` is the narrowest that stopped the Bot during it), and the teams as the chart
   * stands now. Null when the server kept no spend for that month.
   */
  previous: budgetMonthSchema.nullable(),
});
export type BudgetState = z.infer<typeof budgetStateSchema>;

/** Pauses the team `team` leads, or lets it work again. */
export const pauseTeamInputSchema = z.object({ team: memberKeySchema, paused: z.boolean() });

/** Sets a budget, or removes it with `limitCents` null. */
export const setBudgetInputSchema = z
  .object({
    ...scope,
    limitCents: budgetLimitSchema.nullable(),
    warnPercent: warnPercentSchema.default(80),
  })
  .refine(oneScope, ONE_SCOPE);
export type SetBudgetInput = z.infer<typeof setBudgetInputSchema>;

/** The windows the usage history offers, in days. */
export const USAGE_WINDOWS = [7, 30, 90] as const;
export const usageWindowSchema = z.union([z.literal(7), z.literal(30), z.literal(90)]);
export type UsageWindow = z.infer<typeof usageWindowSchema>;

export const usageInputSchema = z.object({ days: usageWindowSchema.default(30) });

const count = z.number().int().nonnegative();

/** Cost in US dollars, tokens and model calls, as Hermes counted them. */
export const usageLineSchema = z.object({
  cost: z.number().nonnegative(),
  tokens: z.object({ input: count, output: count, cacheRead: count, reasoning: count }),
  calls: count,
});
export type UsageLine = z.infer<typeof usageLineSchema>;

/**
 * The company's usage over the last `days`: in all, per local day a conversation started (every
 * day of the window, empty ones too), per model service and model, and per Bot.
 */
export const usageHistorySchema = z.object({
  days: usageWindowSchema,
  total: usageLineSchema,
  byDay: z.array(usageLineSchema.extend({ day: z.string() })),
  /** `name` is Hermes's name for the service; empty when Hermes recorded none. */
  byService: z.array(usageLineSchema.extend({ service: z.string(), name: z.string() })),
  byModel: z.array(usageLineSchema.extend({ model: z.string(), service: z.string() })),
  byBot: z.array(usageLineSchema.extend({ botId: botIdSchema })),
  /** The memory service's own model calls, which no Bot makes (ADR-026). */
  memory: usageLineSchema,
  /** The model calls apps' pages asked for, which no Bot makes either (ADR-028). */
  apps: usageLineSchema,
  /** Finished calls of tools an owner priced; their cost is in the totals, their calls are not. */
  tools: z.object({ cost: z.number().nonnegative(), calls: count }).optional(),
  /** Some calls cost nothing to Hermes: a plan that includes them, or a model without a price. */
  unpriced: z.boolean(),
  /** Bots whose usage Hermes could not give. */
  missing: z.array(botIdSchema),
});
export type UsageHistory = z.infer<typeof usageHistorySchema>;
