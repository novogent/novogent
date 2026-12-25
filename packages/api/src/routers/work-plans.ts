import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { standingOf } from "../access/authority";
import { cardFor } from "../company/company-board";
import {
  PlanGone,
  planOfCard,
  planOfStep,
  planView,
  resumePlan,
  returnPart,
  ReturnRefused,
  stopPlan,
} from "../company/work-plans";
import { CardGone, CardRefused } from "../company/board";
import { personProcedure, protectedProcedure, signature } from "../index";
import { botIdSchema } from "../schemas/bots";
import { cardIdSchema } from "../schemas/hub";
import {
  changedPlanSchema,
  planIdSchema,
  returnPartInputSchema,
  workPlanSchema,
} from "../schemas/work-plans";

// Work handed over in parts (ADR-024). A reader sees the parts whose cards they may see, and Stop
// and Resume change those alone.

const planInput = z.object({ id: planIdSchema });

function refused(error: unknown): never {
  if (error instanceof PlanGone || error instanceof CardGone) throw new ORPCError("NOT_FOUND");
  if (error instanceof ReturnRefused)
    throw new ORPCError("BAD_REQUEST", { message: error.message });
  if (error instanceof CardRefused)
    throw new ORPCError("CONFLICT", {
      message: "The board did not take the part back. Read it again before the next try.",
    });
  throw error;
}

export const workPlansRouter = {
  /** One plan with where each part stands and what came of it. */
  get: protectedProcedure
    .input(planInput)
    .output(workPlanSchema)
    .handler(async ({ context, input }) => {
      const plan = await planView(context, input.id);
      if (!plan) throw new ORPCError("NOT_FOUND");
      return plan;
    }),

  /** The plan a card is a part of; null for a card on its own. */
  ofCard: protectedProcedure
    .input(z.object({ cardId: cardIdSchema }))
    .output(workPlanSchema.nullable())
    .handler(({ context, input }) =>
      cardFor(context, input.cardId)
        .then(() => planOfCard(context, input.cardId))
        .catch(refused),
    ),

  /**
   * The plan a Bot handed over under a title, for the step that did it in a chat: the one made
   * nearest to `at` (ms), or the newest.
   */
  ofStep: protectedProcedure
    .input(
      z.object({
        botId: botIdSchema,
        title: z.string().min(1).max(400),
        at: z.number().int().positive().optional(),
      }),
    )
    .output(workPlanSchema.nullable())
    .handler(({ context, input }) => planOfStep(context, input)),

  /** Holds every open part the caller may change; a Bot that works on one stops. */
  stop: protectedProcedure
    .input(planInput)
    .output(changedPlanSchema)
    .handler(({ context, input }) =>
      stopPlan(context, input.id, signature(context)).catch(refused),
    ),

  /** Goes on with the parts that were held or failed. Finished parts stay as they are. */
  resume: personProcedure
    .input(planInput)
    .output(changedPlanSchema)
    .handler(({ context, input }) =>
      resumePlan(context, input.id, context.person, standingOf(context)).catch(refused),
    ),

  /**
   * For the Bot that works on a part: sends an earlier one back with what is wrong. That part is
   * done again and this one after it, so the run ends here.
   */
  sendBack: protectedProcedure
    .input(returnPartInputSchema)
    .output(z.object({ part: z.number().int() }))
    .handler(({ context, input }) =>
      cardFor(context, input.id)
        .then(() =>
          returnPart(context, input, {
            actor: context.actor,
            name: signature(context),
            asker: standingOf(context),
          }),
        )
        .catch(refused),
    ),
};
