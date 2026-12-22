import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { standingOf } from "../access/authority";
import { boardFor } from "../access/filters";
import { CardGone, CardRefused } from "../company/board";
import {
  assignCard,
  commentCard,
  createCompanyCard,
  editCard,
  moveCard,
  companyBoard,
  cardFor,
  linksFor,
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

// Whoever may give a Bot work opens, moves and comments on its cards, everyone those no Bot holds,
// and Hermes's own card history records each change. Live changes reach open screens through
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
  list: protectedProcedure
    .output(boardSchema)
    .handler(async ({ context }) => boardFor(context.access, await companyBoard(context))),

  /** One card with what it asks for, what came of it, its comments, history and links. */
  card: protectedProcedure
    .input(z.object({ id: cardIdSchema }))
    .output(cardViewSchema)
    .handler(({ context, input }) =>
      cardFor(context, input.id)
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => {
          if (error instanceof CardGone) throw new ORPCError("NOT_FOUND");
          throw error;
        }),
    ),

  /** Opens a card; one for a Bot starts as soon as Hermes's dispatcher hands it over. */
  create: protectedProcedure
    .input(createCardInputSchema)
    .output(cardViewSchema)
    .handler(({ context, input }) => {
      if (input.botId) context.access.require(input.botId, "assign");
      return createCompanyCard(context, input, standingOf(context));
    }),

  /** Moves a card to another column, or archives it; the move back undoes it. */
  move: protectedProcedure
    .input(moveCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      cardFor(context, input.id)
        .then(() => moveCard(context, input, signature(context), standingOf(context)))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Gives a card to another Bot, or to nobody. */
  assign: protectedProcedure
    .input(assignCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) => {
      if (input.botId) context.access.require(input.botId, "assign");
      return cardFor(context, input.id)
        .then(() => assignCard(context, input, standingOf(context)))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors));
    }),

  /** Comments on a card in the signed-in person's name. */
  comment: signedInProcedure
    .input(commentCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      cardFor(context, input.id)
        .then(() => commentCard(context, input, context.session.user.name, context.session.user.id))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Renames a card or changes what it asks for. */
  edit: protectedProcedure
    .input(editCardInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      cardFor(context, input.id)
        .then(() => editCard(context, input, standingOf(context)))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors)),
    ),
};
