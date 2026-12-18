import { ORPCError } from "@orpc/server";

import { answerCard, CardMoved, CardNotFound, readBoard } from "../company/hub";
import { protectedProcedure, signedInProcedure } from "../index";
import { answerCardInputSchema, blockedCardSchema, hubBoardSchema } from "../schemas/hub";
import { fromHermes } from "./memory";

export const hubRouter = {
  /** The cards blocked on a person and the cards Bots work on now, from Hermes's board. */
  board: protectedProcedure.output(hubBoardSchema).handler(({ context }) =>
    context
      .hermes()
      .then((hub) => readBoard(hub.api))
      // The Hub still shows decisions, asks and goals while the board is away.
      .catch(() => ({ blocked: [], working: [], boardRead: false })),
  ),

  /** Answers a card blocked on a person in their name and sends the card back to its Bot. */
  answerCard: signedInProcedure
    .input(answerCardInputSchema)
    .output(blockedCardSchema.pick({ id: true }))
    .errors({ CARD_MOVED: { status: 409 } })
    .handler(({ context, input, errors }) =>
      fromHermes(context, (hub) =>
        answerCard(hub.api, input, context.session.user.name).catch((error: unknown) => {
          if (error instanceof CardNotFound) throw new ORPCError("NOT_FOUND");
          if (error instanceof CardMoved) throw errors.CARD_MOVED();
          throw error;
        }),
      ),
    ),
};
