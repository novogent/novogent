import { z } from "zod";

import type { Access } from "../access/access";
import { scorecardFor, worksWith } from "../access/filters";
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

/** The Bots whose reports the caller reads: those they talk to or give work to. */
const works = (access: Access) => [
  ...new Set([...access.bots("message"), ...access.bots("assign")]),
];

export const reportsRouter = {
  /** The weeks with a scorecard, the reports Bots published, newest first, and the review Bot. */
  state: protectedProcedure
    .input(reportsListInputSchema)
    .output(reportsStateSchema)
    .handler(async ({ context, input }) => {
      const { policy, updatedAt } = await readPolicy(context.db);
      return {
        scorecards: await goalDesk(context).scorecardWeeks(),
        reports: await reportDesk(context.db).list(
          input.limit,
          context.access.owner ? undefined : works(context.access),
        ),
        reviewBot:
          policy.reviewBot && context.access.sees(policy.reviewBot) ? policy.reviewBot : null,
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
      if (!view || !worksWith(context.access, view.botId)) throw errors.NOT_FOUND();
      return view;
    }),

  /** A week's scorecard composed from the goals' measurements; this week's without `weekStart`. */
  scorecard: protectedProcedure
    .input(scorecardInputSchema)
    .output(scorecardSchema)
    .handler(async ({ context, input }) =>
      scorecardFor(
        context.access,
        await goalDesk(context).scorecard(weekStart(input.weekStart ?? Date.now())),
      ),
    ),
};
