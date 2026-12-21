import { z } from "zod";

import { BindingError } from "../company/bindings";
import { companyDirectory, type CompanySource } from "../company/installations";
import { budgetDesk } from "../company/budget";
import { parseMember } from "../company/organization";
import { companyUsage } from "../company/usage";
import { memoryUsageOver } from "../memory/model";
import { protectedProcedure, superadminProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import {
  budgetStateSchema,
  setBudgetInputSchema,
  usageHistorySchema,
  usageInputSchema,
} from "../schemas/budget";

async function requireMember(context: CompanySource, id: string) {
  const { bots, complete } = await companyDirectory(context);
  if (!bots.some((bot) => bot.id === id))
    throw new BindingError(complete ? "unknown" : "unreachable");
}

export const budgetRouter = {
  /**
   * This month's spend per Bot and per model from Hermes's accounting, the budgets and the stops
   * in force. Every member reads it; only the superadmin changes it.
   */
  state: protectedProcedure.output(budgetStateSchema).handler(async ({ context }) => {
    const desk = budgetDesk(context);
    return { ...(await desk.state()), canEdit: context.person?.superadmin === true };
  }),

  /**
   * The company's cost, tokens and model calls over the last 7, 30 or 90 days from Hermes's own
   * accounting and the memory service's metered calls, per day, model service, model and Bot.
   * Every member reads it.
   */
  usage: protectedProcedure
    .input(usageInputSchema)
    .output(usageHistorySchema)
    .handler(async ({ context, input }) => {
      const memory = await memoryUsageOver(context.db, input.days);
      return companyUsage(context, input.days, Date.now(), memory);
    }),

  /**
   * Sets the company's budget, a Bot's or a team's, or removes it with `limitCents` null. The
   * change is an audit entry with its undo, and the budget applies at once: a limit below this
   * month's spend stops its Bots, a limit above it lets them run again.
   */
  set: superadminProcedure
    .input(setBudgetInputSchema)
    .output(budgetStateSchema)
    .handler(async ({ context, input }) => {
      const lead = input.team ? parseMember(input.team) : null;
      const botId = input.botId ?? (lead?.kind === "bot" ? lead.ref : null);
      if (botId && input.limitCents !== null) await requireMember(context, botId);
      const desk = budgetDesk(context);
      await desk.setRule(
        context.actor,
        { botId: input.botId, team: input.team },
        input.limitCents === null
          ? null
          : { limitCents: input.limitCents, warnPercent: input.warnPercent },
      );
      return { ...(await desk.state()), canEdit: true };
    }),

  /**
   * Pauses the whole company at once: no routine, task, goal step or message to a Bot starts until
   * someone resumes, on every channel; work already running finishes. Any member may pause, as any
   * member may pause a routine; `paused` is false when the company was already paused.
   */
  pauseAll: protectedProcedure
    .output(z.object({ paused: z.boolean() }))
    .handler(async ({ context }) => ({
      paused: await budgetDesk(context).pauseAll(context.actor),
    })),

  /**
   * Ends the company-wide pause, whoever made it; held routines catch up once and waiting tasks
   * start. A Bot its budget stopped stays stopped.
   */
  resumeAll: protectedProcedure
    .output(z.object({ resumed: z.boolean() }))
    .handler(async ({ context }) => ({
      resumed: await budgetDesk(context).resumeAll(),
    })),

  /** Lets a Bot a budget stopped run for the rest of the month. */
  resume: superadminProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(z.object({ resumed: z.boolean() }))
    .handler(async ({ context, input }) => {
      await requireMember(context, input.botId);
      return {
        resumed: await budgetDesk(context).resume(context.actor, input.botId),
      };
    }),
};
