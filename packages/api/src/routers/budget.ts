import { z } from "zod";

import { budgetFor } from "../access/filters";
import { appUsageOver } from "../apps/ask-limits";
import { BindingError } from "../company/bindings";
import { companyDirectory, type CompanySource } from "../company/installations";
import { budgetDesk } from "../company/budget";
import { parseMember } from "../company/organization";
import { companyUsage } from "../company/usage";
import { memoryUsageOver } from "../memory/model";
import { noSuchBot, type Access } from "../access/access";
import { personProcedure, protectedProcedure, superadminProcedure } from "../index";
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

/** Whoever sets budgets sets them for the Bots they see; one whose Bot is gone stays an owner's. */
function requireSeen(access: Access, botId: string | null) {
  if (botId !== null && !access.owner && !access.sees(botId)) throw noSuchBot();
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
    .handler(async ({ context, input }) => {
      const { access, db } = context;
      const metered = access.owner
        ? {
            memory: await memoryUsageOver(db, input.days),
            apps: await appUsageOver(db, input.days),
          }
        : undefined;
      return companyUsage(context, input.days, Date.now(), metered, (id) => access.sees(id));
    }),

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
