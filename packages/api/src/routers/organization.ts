import { chartFor } from "../access/filters";
import { handOver, NothingToHandOver } from "../company/handover";
import {
  BotTitle,
  KeepsForBots,
  MemberNotFound,
  organizationDesk,
  ReportingCycle,
} from "../company/organization";
import { protectedProcedure, superadminProcedure } from "../index";
import {
  handOverInputSchema,
  handOverResultSchema,
  organizationSchema,
  setMemberInputSchema,
} from "../schemas/organization";

// The organization chart (ADR-024): every person and Bot with titles and reporting lines, and what
// each Bot keeps. Everyone reads it; the superadmin changes it, a Bot changes its own entry through
// the plugin, and every change is an audit entry with its undo.

export const organizationRouter = {
  chart: protectedProcedure
    .output(organizationSchema)
    .handler(async ({ context }) =>
      chartFor(context.access, await organizationDesk(context).chart(context.access.owner)),
    ),

  /** Sets whom a member reports to and, for a person, their title, for a Bot what it keeps. */
  set: superadminProcedure
    .input(setMemberInputSchema)
    .output(organizationSchema)
    .errors({
      NOT_FOUND: {},
      CYCLE: { status: 409 },
      BOT_TITLE: { status: 422 },
      KEEPS_FOR_BOTS: { status: 422 },
    })
    .handler(async ({ context, input, errors }) => {
      const desk = organizationDesk(context);
      await desk.set(context.actor, input).catch((error: unknown) => {
        if (error instanceof MemberNotFound) throw errors.NOT_FOUND();
        if (error instanceof ReportingCycle) throw errors.CYCLE();
        if (error instanceof BotTitle) throw errors.BOT_TITLE();
        if (error instanceof KeepsForBots) throw errors.KEEPS_FOR_BOTS();
        throw error;
      });
      return desk.chart(true);
    }),

  /**
   * Hands a team to another lead: the lines, the team budget and, while memory is on, the team's
   * memory move together, as one change in the change log that undoes as one.
   */
  handOver: superadminProcedure
    .input(handOverInputSchema)
    .output(handOverResultSchema)
    .errors({ NOT_FOUND: {}, CYCLE: { status: 409 }, NOTHING_TO_HAND_OVER: { status: 409 } })
    .handler(async ({ context, input, errors }) => {
      const moved = await handOver(context, context.actor, input).catch((error: unknown) => {
        if (error instanceof MemberNotFound) throw errors.NOT_FOUND();
        if (error instanceof ReportingCycle) throw errors.CYCLE();
        if (error instanceof NothingToHandOver) throw errors.NOTHING_TO_HAND_OVER();
        throw error;
      });
      return { ...moved, chart: await organizationDesk(context).chart(true) };
    }),
};
