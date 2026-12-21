import { ORPCError } from "@orpc/server";

import { CardGone, CardRefused } from "../company/board";
import { answerCard, readBoard } from "../company/hub";
import { protectedProcedure, signedInProcedure } from "../index";
import { answerCardInputSchema, blockedCardSchema, hubBoardSchema } from "../schemas/hub";

export const hubRouter = {
  /** The cards blocked on a person and the work under way across the company's boards. */
  board: protectedProcedure
    .output(hubBoardSchema)
    .handler(({ context }) =>
      readBoard(context).catch(() => ({ blocked: [], working: [], boardRead: false })),
    ),

  /** Answers a card blocked on a person in their name and sends the card back to its Bot. */
  answerCard: signedInProcedure
    .input(answerCardInputSchema)
    .output(blockedCardSchema.pick({ id: true }))
    .errors({ CARD_MOVED: { status: 409 } })
    .handler(({ context, input, errors }) =>
      answerCard(context, input, context.session.user.name).catch((error: unknown) => {
        if (error instanceof CardGone) throw new ORPCError("NOT_FOUND");
        if (error instanceof CardRefused) throw errors.CARD_MOVED();
        throw error;
      }),
    ),
};
