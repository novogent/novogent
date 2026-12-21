import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { CardGone, CardRefused } from "../company/board";
import {
  assignCard,
  commentCard,
  createCompanyCard,
  editCard,
  moveCard,
  companyBoard,
  companyCard,
} from "../company/company-board";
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

// The board is the company's: every signed-in person opens, moves and comments on its cards, and
// Hermes's own card history records each change. Live changes reach open screens through
// `live.watch` under the `board` topic.

const cardErrors = { CARD_REFUSED: { status: 409 } } as const;

/** A board refusal as the error a client acts on. */
function refusal(error: unknown, errors: { CARD_REFUSED: () => Error }): never {
  if (error instanceof CardGone) throw new ORPCError("NOT_FOUND");
  if (error instanceof CardRefused) throw errors.CARD_REFUSED();
  throw error;
}

export const boardRouter = {
  /** Every column of Hermes's board with its cards. */
  list: protectedProcedure.output(boardSchema).handler(({ context }) => companyBoard(context)),

  /** One card with what it asks for, what came of it, its comments, history and links. */
  card: protectedProcedure
    .input(z.object({ id: cardIdSchema }))
    .output(cardViewSchema)
    .handler(({ context, input }) =>
      companyCard(context, input.id).catch((error: unknown) => {
        if (error instanceof CardGone) throw new ORPCError("NOT_FOUND");
        throw error;
      }),
    ),

  /** Opens a card; one for a Bot starts as soon as Hermes's dispatcher hands it over. */
  create: protectedProcedure
    .input(createCardInputSchema)
    .output(cardViewSchema)
    .handler(({ context, input }) => createCompanyCard(context, input)),

  /** Moves a card to another column, or archives it; the move back undoes it. */
  move: protectedProcedure
    .input(moveCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      moveCard(context, input, signature(context)).catch((error: unknown) =>
        refusal(error, errors),
      ),
    ),

  /** Gives a card to another Bot, or to nobody. */
  assign: protectedProcedure
    .input(assignCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      assignCard(context, input).catch((error: unknown) => refusal(error, errors)),
    ),

  /** Comments on a card in the signed-in person's name. */
  comment: signedInProcedure
    .input(commentCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      commentCard(context, input, context.session.user.name).catch((error: unknown) =>
        refusal(error, errors),
      ),
    ),

  /** Renames a card or changes what it asks for. */
  edit: protectedProcedure
    .input(editCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      editCard(context, input).catch((error: unknown) => refusal(error, errors)),
    ),
};
