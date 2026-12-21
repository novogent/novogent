import { z } from "zod";

import { goalDesk, weekStart } from "../company/goals";
import { readPolicy } from "../company/policy";
import { reportDesk } from "../company/reports";
import { protectedProcedure } from "../index";
import {
  reportIdSchema,
  reportsListInputSchema,
  reportsStateSchema,
  reportViewSchema,
  scorecardInputSchema,
  scorecardSchema,
} from "../schemas/reports";

export const reportsRouter = {
  /** The weeks with a scorecard, the reports Bots published, newest first, and the review Bot. */
  state: protectedProcedure
    .input(reportsListInputSchema)
    .output(reportsStateSchema)
    .handler(async ({ context, input }) => {
      const { policy, updatedAt } = await readPolicy(context.db);
      return {
        scorecards: await goalDesk(context.db, context.hermes).scorecardWeeks(),
        reports: await reportDesk(context.db).list(input.limit),
        reviewBot: policy.reviewBot,
        policyUpdatedAt: updatedAt?.getTime() ?? null,
      };
    }),

  /** One report with its Markdown body. */
  report: protectedProcedure
    .input(z.object({ id: reportIdSchema }))
    .output(reportViewSchema)
    .errors({ NOT_FOUND: { status: 404 } })
    .handler(async ({ context, input, errors }) => {
      const view = await reportDesk(context.db).read(input.id);
      if (!view) throw errors.NOT_FOUND();
      return view;
    }),

  /** A week's scorecard composed from the goals' measurements; this week's without `weekStart`. */
  scorecard: protectedProcedure
    .input(scorecardInputSchema)
    .output(scorecardSchema)
    .handler(({ context, input }) =>
      goalDesk(context.db, context.hermes).scorecard(weekStart(input.weekStart ?? Date.now())),
    ),
};
