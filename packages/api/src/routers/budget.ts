import { z } from "zod";

import { budgetFor } from "../access/filters";
import { appUsageOver } from "../apps/ask-limits";
import { BindingError } from "../company/bindings";
import { companyDirectory, type CompanySource } from "../company/installations";
import { budgetDesk } from "../company/budget";
import { organizationDesk, parseMember } from "../company/organization";
import { companyUsage } from "../company/usage";
import { namesOfWork, usageByWork, workCost } from "../company/work-cost";
import { workLimitDesk } from "../company/work-limits";
import { refreshWorkUsage } from "../company/work-usage";
import { readPolicy } from "../company/policy";
import { toolUsageOver } from "../company/tool-charges";
import { readPlanPrices, setPlanPrice } from "../company/plan-prices";
import { planPricesSchema, setPlanPriceSchema } from "../schemas/plan-prices";
import { leaveWorth, worthALook } from "../company/worth";
import { memoryUsageOver } from "../memory/model";
import { noSuchBot, type Access } from "../access/access";
import {
  personProcedure,
  protectedProcedure,
  signedInProcedure,
  superadminProcedure,
} from "../index";
import { botIdSchema } from "../schemas/bots";
import {
  budgetStateSchema,
  pauseTeamInputSchema,
  setBudgetInputSchema,
  usageHistorySchema,
  usageInputSchema,
  type UsageHistory,
  type UsageWindow,
} from "../schemas/budget";
import {
  workCostInputSchema,
  workCostSchema,
  workUsageInputSchema,
  workUsageSchema,
} from "../schemas/work-cost";
import {
  limitScopeSchema,
  setLimitInputSchema,
  workLimitsSchema,
  type LimitScope,
} from "../schemas/work-limits";
import { leaveMissedSchema, missedRoutinesSchema, workPleaSchema } from "../schemas/pleas";
import { leaveWorthInputSchema, worthItemSchema } from "../schemas/worth";
import { listRoutines } from "./routines";

const WORTH_SHOWN = 20;

async function requireMember(context: CompanySource, id: string) {
  const { bots, complete } = await companyDirectory(context);
  if (!bots.some((bot) => bot.id === id))
    throw new BindingError(complete ? "unknown" : "unreachable");
}

/** Whoever sets budgets sets them for the Bots they see; one whose Bot is gone stays an owner's. */
function requireSeen(access: Access, botId: string | null) {
  if (botId !== null && !access.owner && !access.sees(botId)) throw noSuchBot();
}

/** As {@link requireSeen}, for a Bot or the Bot that leads a team. */
function requireLimitScope(access: Access, { botId, team }: LimitScope) {
  const lead = team ? parseMember(team) : null;
  requireSeen(access, botId ?? (lead?.kind === "bot" ? lead.ref : null));
}

/** The period's usage as the caller reads it: a member without the Bots they do not see. */
async function usageOver(
  context: CompanySource & { access: Access },
  days: UsageWindow,
): Promise<UsageHistory> {
  const { access, db } = context;
  const tools = await toolUsageOver(db, days);
  const metered = access.owner
    ? { memory: await memoryUsageOver(db, days), apps: await appUsageOver(db, days), tools }
    : { memory: [], apps: [], tools };
  return companyUsage(context, days, Date.now(), metered, (id) => access.sees(id));
}

export const budgetRouter = {
  /**
   * This month's spend per Bot and per model from Hermes's accounting, the budgets and the stops
   * in force. A member reads it for the Bots they see; whoever may set budgets changes it.
   */
  state: protectedProcedure.output(budgetStateSchema).handler(async ({ context }) => {
    const desk = budgetDesk(context);
    return budgetFor(context.access, {
      ...(await desk.state()),
      canEdit: context.access.allows("budget"),
    });
  }),

  /**
   * The company's cost, tokens and model calls over the last 7, 30 or 90 days from Hermes's own
   * accounting and the metered calls of the memory service and of apps' pages, per day, model service, model and Bot.
   * A member reads the Bots they see, summed without the rest.
   */
  usage: protectedProcedure
    .input(usageInputSchema)
    .output(usageHistorySchema)
    .handler(({ context, input }) => usageOver(context, input.days)),

  /**
   * The same period's usage by the work it was for: per kind, the ten costliest pieces of work and
   * what made the costliest day, for whoever may see the company's costs and on the Bots they see.
   * Work they may not read has its Bot and its sum, no name.
   */
  workUsage: protectedProcedure
    .input(workUsageInputSchema)
    .output(workUsageSchema)
    .handler(async ({ context, input }) => {
      // The record first, so Hermes's total never lags behind the parts named in it.
      await refreshWorkUsage(context);
      return usageByWork(context, await usageOver(context, input.days));
    }),

  /**
   * What one routine, card, project, group or conversation cost: its runs, its helpers' share, and
   * the models, tokens and calls behind the sum.
   */
  workCost: protectedProcedure
    .input(workCostInputSchema)
    .output(workCostSchema)
    .handler(({ context, input }) => workCost(context, input)),

  /**
   * Sets the company's budget, a Bot's or a team's, or removes it with `limitCents` null. The
   * change is an audit entry with its undo, and the budget applies at once: a limit below this
   * month's spend stops its Bots, a limit above it lets them run again.
   */
  set: personProcedure
    .input(setBudgetInputSchema)
    .output(budgetStateSchema)
    .handler(async ({ context, input }) => {
      const lead = input.team ? parseMember(input.team) : null;
      const botId = input.botId ?? (lead?.kind === "bot" ? lead.ref : null);
      requireSeen(context.access, botId);
      if (botId && input.limitCents !== null) await requireMember(context, botId);
      const desk = budgetDesk(context);
      await desk.setRule(
        context.actor,
        { botId: input.botId, team: input.team },
        input.limitCents === null
          ? null
          : { limitCents: input.limitCents, warnPercent: input.warnPercent },
      );
      return budgetFor(context.access, { ...(await desk.state()), canEdit: true });
    }),

  /**
   * The limits on work: starts without a person in 24 hours, and the use of a Bot, a team or the
   * workspace in a day or a week, with what waits for them now.
   */
  limits: protectedProcedure
    .output(workLimitsSchema)
    .handler(async ({ context }) =>
      workLimitDesk(context).view(context.access, await namesOfWork(context)),
    ),

  /**
   * Sets a limit on work; `amount` null turns the one on starts off and removes one on use. The
   * change is an audit entry with its undo and applies at once.
   */
  setLimit: personProcedure
    .input(setLimitInputSchema)
    .output(workLimitsSchema)
    .handler(async ({ context, input }) => {
      const { amount, period, ...scope } = input;
      requireLimitScope(context.access, scope);
      if (scope.botId && amount !== null) await requireMember(context, scope.botId);
      const desk = workLimitDesk(context);
      await desk.set(context.actor, scope, { amount, period });
      return desk.view(context.access, await namesOfWork(context));
    }),

  /** Allows half as much again until the period of a reached limit ends; false when none waits. */
  allowMore: personProcedure
    .input(limitScopeSchema)
    .output(z.object({ allowed: z.boolean() }))
    .handler(async ({ context, input }) => {
      requireLimitScope(context.access, input);
      return { allowed: await workLimitDesk(context).allowMore(context.actor, input) };
    }),

  /**
   * Work that costs and nobody seems to use, the costliest first: routines that find nothing, keep
   * failing or bring results nobody opens, and Bots nobody writes to. It counts and names no reader.
   */
  worthALook: superadminProcedure.output(z.array(worthItemSchema)).handler(async ({ context }) => {
    await refreshWorkUsage(context);
    const [{ listing }, { policy }] = await Promise.all([
      listRoutines(context),
      readPolicy(context.db),
    ]);
    const { routines } = listing;
    const found = await worthALook(context.db, { routines, reviewBot: policy.reviewBot });
    return found.slice(0, WORTH_SHOWN);
  }),

  /** Leaves a finding alone for 30 days, or brings it back. */
  leaveWorth: superadminProcedure
    .input(leaveWorthInputSchema)
    .output(z.object({ saved: z.literal(true) }))
    .handler(async ({ context, input }) => {
      await leaveWorth(context.db, input);
      return { saved: true };
    }),

  /** What an owner pays each month for each plan; no budget counts it. */
  plans: protectedProcedure
    .output(planPricesSchema)
    .handler(({ context }) => readPlanPrices(context.db)),

  /** Sets what a plan costs each month, or takes the price away. An audit entry with its undo. */
  setPlanPrice: superadminProcedure
    .input(setPlanPriceSchema)
    .output(planPricesSchema)
    .handler(async ({ context, input: { service, price } }) => {
      await setPlanPrice(context.db, context.actor, service, price);
      return readPlanPrices(context.db);
    }),

  /** Record the pause immediately. The state reports which machines have confirmed it. */
  pauseAll: superadminProcedure
    .output(z.object({ paused: z.boolean() }))
    .handler(async ({ context }) => ({
      paused: await budgetDesk(context).pauseAll(context.actor),
    })),

  /**
   * Lift the company pause. Independent root pauses and Bot budgets continue to hold.
   */
  resumeAll: superadminProcedure
    .output(z.object({ resumed: z.boolean() }))
    .handler(async ({ context }) => ({
      resumed: await budgetDesk(context).resumeAll(context.actor),
    })),

  /**
   * Pauses the Bots of one team, or lets them work again: running work ends, routines and cards
   * wait and people's messages are kept. An audit entry with its undo.
   */
  pauseTeam: superadminProcedure
    .input(pauseTeamInputSchema)
    .output(z.object({ changed: z.boolean() }))
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input: { team, paused }, errors }) => {
      if (paused && !(await organizationDesk(context).chart(true)).teams.includes(team))
        throw errors.NOT_FOUND();
      return { changed: await budgetDesk(context).pauseTeam(context.actor, team, paused) };
    }),

  /**
   * Asks the owners to let the Bot, or the paused workspace, work again. However many ask, the
   * owners have one item; `asked` is false when nothing holds the Bot.
   */
  askOwner: signedInProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(z.object({ asked: z.boolean() }))
    .handler(async ({ context, input: { botId } }) => {
      const { id, name } = context.session.user;
      return { asked: await budgetDesk(context).askOwner({ id, name }, botId) };
    }),

  /** Who asks for which stopped Bot: everybody for an owner, a person's own wishes for anyone else. */
  pleas: signedInProcedure.output(z.array(workPleaSchema)).handler(async ({ context }) => {
    const pleas = await budgetDesk(context).pleas();
    if (context.access.owner) return pleas;
    const mine = context.session.user.id;
    return pleas.flatMap((plea) => {
      const people = plea.people.filter(({ id }) => id === mine);
      return people.length > 0 ? [{ ...plea, people }] : [];
    });
  }),

  /** The routines whose time passed while their Bot was stopped; no Bot makes up for them itself. */
  missed: superadminProcedure
    .output(z.array(missedRoutinesSchema))
    .handler(({ context }) => budgetDesk(context).missed()),

  /** Takes a missed routine off the list, or all of a Bot's. */
  leaveMissed: superadminProcedure
    .input(leaveMissedSchema)
    .output(z.object({ left: z.boolean() }))
    .handler(async ({ context, input: { botId, routineId } }) => ({
      left: await budgetDesk(context).leaveMissed(botId, routineId),
    })),

  /** Lets a Bot a budget stopped run for the rest of the month. */
  resume: personProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(z.object({ resumed: z.boolean() }))
    .handler(async ({ context, input }) => {
      requireSeen(context.access, input.botId);
      await requireMember(context, input.botId);
      return {
        resumed: await budgetDesk(context).resume(context.actor, input.botId),
      };
    }),
};
