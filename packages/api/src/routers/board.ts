import { ORPCError } from "@orpc/server";
import { z } from "zod";

import {
  assignCard,
  CardGone,
  CardRefused,
  commentCard,
  createCard,
  editCard,
  moveCard,
  readBoard,
  readCard,
} from "../company/board";
import { protectedProcedure, signature, signedInProcedure } from "../index";
import {
  assignCardInputSchema,
  boardSchema,
  cardViewSchema,
  commentCardInputSchema,
  createCardInputSchema,
  editCardInputSchema,
  moveCardInputSchema,
} from "../schemas/board";
import { cardIdSchema } from "../schemas/hub";
import { fromHermes } from "./memory";

// The board is the company's: every signed-in person opens, moves and comments on its cards, and
// Hermes's own card history records each change. Live changes reach open screens through
// `live.watch` under the `board` topic.

const cardErrors = { CARD_REFUSED: { status: 409 } } as const;

/** A board refusal as the error a client acts on; anything else goes on to `fromHermes`. */
function refusal(error: unknown, errors: { CARD_REFUSED: () => Error }): never {
  if (error instanceof CardGone) throw new ORPCError("NOT_FOUND");
  if (error instanceof CardRefused) throw errors.CARD_REFUSED();
  throw error;
}

export const boardRouter = {
  /** Every column of Hermes's board with its cards. */
  list: protectedProcedure
    .output(boardSchema)
    .handler(({ context }) => fromHermes(context, (hub) => readBoard(hub))),

  /** One card with what it asks for, what came of it, its comments, history and links. */
  card: protectedProcedure
    .input(z.object({ id: cardIdSchema }))
    .output(cardViewSchema)
    .handler(({ context, input }) =>
      fromHermes(context, (hub) =>
        readCard(hub, input.id).catch((error: unknown) => {
          if (error instanceof CardGone) throw new ORPCError("NOT_FOUND");
          throw error;
        }),
      ),
    ),

  /** Opens a card; one for a Bot starts as soon as Hermes's dispatcher hands it over. */
  create: protectedProcedure
    .input(createCardInputSchema)
    .output(cardViewSchema)
    .handler(({ context, input }) =>
      fromHermes(context, (hub) => createCard(hub, input), input.botId ?? undefined),
    ),

  /** Moves a card to another column, or archives it; the move back undoes it. */
  move: protectedProcedure
    .input(moveCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      fromHermes(context, (hub) =>
        moveCard(hub, input, signature(context)).catch((error: unknown) => refusal(error, errors)),
      ),
    ),

  /** Gives a card to another Bot, or to nobody. */
  assign: protectedProcedure
    .input(assignCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      fromHermes(
        context,
        (hub) => assignCard(hub, input).catch((error: unknown) => refusal(error, errors)),
        input.botId ?? undefined,
      ),
    ),

  /** Comments on a card in the signed-in person's name. */
  comment: signedInProcedure
    .input(commentCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      fromHermes(context, (hub) =>
        commentCard(hub, input, context.session.user.name).catch((error: unknown) =>
          refusal(error, errors),
        ),
      ),
    ),

  /** Renames a card or changes what it asks for. */
  edit: protectedProcedure
    .input(editCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      fromHermes(context, (hub) =>
        editCard(hub, input).catch((error: unknown) => refusal(error, errors)),
      ),
    ),
};
