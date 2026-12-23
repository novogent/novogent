import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { standingOf } from "../access/authority";
import { boardFor } from "../access/filters";
import { CardGone, CardRefused, LinkRefused } from "../company/board";
import {
  assignCard,
  attachToCard,
  commentCard,
  createCompanyCard,
  editCard,
  linkCard,
  moveCard,
  companyBoard,
  cardFor,
  linksFor,
  readCardFile,
  removeFromCard,
  unlinkCard,
} from "../company/company-board";
import { uploadName } from "../files/upload-names";
import { protectedProcedure, signature, signedInProcedure } from "../index";
import {
  assignCardInputSchema,
  boardSchema,
  CARD_MAX_FILE_BYTES,
  cardFileInputSchema,
  cardLinkInputSchema,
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
/** Why a card cannot wait for another, on top of a refused change. */
const linkErrors = {
  ...cardErrors,
  /** The two would wait for each other. */
  LINK_CYCLE: { status: 409 },
  /** A Bot works on the card already. */
  LINK_RUNNING: { status: 409 },
  /** The two lie on the boards of two computers. */
  LINK_ELSEWHERE: { status: 409 },
} as const;
const LINK_CODES = {
  cycle: "LINK_CYCLE",
  running: "LINK_RUNNING",
  elsewhere: "LINK_ELSEWHERE",
} as const;
type LinkCode = (typeof LINK_CODES)[keyof typeof LINK_CODES];

/** A board refusal as the error a client acts on. */
function refusal(
  error: unknown,
  errors: { CARD_REFUSED: () => Error } & Partial<Record<LinkCode, () => Error>>,
): never {
  if (error instanceof CardGone) throw new ORPCError("NOT_FOUND");
  if (error instanceof LinkRefused)
    throw (errors[LINK_CODES[error.reason]] ?? errors.CARD_REFUSED)();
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
    .errors(linkErrors)
    .handler(({ context, input, errors }) => {
      if (input.botId) context.access.require(input.botId, "assign");
      return Promise.all((input.waitsOn ?? []).map((id) => cardFor(context, id)))
        .then(() => createCompanyCard(context, input, standingOf(context)))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors));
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

  /** Renames a card, changes what it asks for or how soon it is started. */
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

  /** Makes a card wait until another is done; the caller must see both. */
  link: protectedProcedure
    .input(cardLinkInputSchema)
    .output(cardViewSchema)
    .errors(linkErrors)
    .handler(({ context, input, errors }) =>
      Promise.all([cardFor(context, input.id), cardFor(context, input.waitsOn)])
        .then(() => linkCard(context, input, standingOf(context)))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Lets a card go on without one it waits for; `link` undoes it. */
  unlink: protectedProcedure
    .input(cardLinkInputSchema)
    .output(cardViewSchema)
    .errors(linkErrors)
    .handler(({ context, input, errors }) =>
      Promise.all([cardFor(context, input.id), cardFor(context, input.waitsOn)])
        .then(() => unlinkCard(context, input, standingOf(context)))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Keeps a file with a card, where its Bot finds it. A Bot attaches with its own tools. */
  attach: signedInProcedure
    .input(z.object({ id: cardIdSchema, file: z.file().max(CARD_MAX_FILE_BYTES) }))
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(async ({ context, input, errors }) => {
      const { id, file } = input;
      const bytes = new Uint8Array(await file.arrayBuffer());
      return cardFor(context, id)
        .then(() =>
          attachToCard(
            context,
            { id, name: uploadName(file.name.slice(-200)) || "file", type: file.type, bytes },
            context.session.user.name,
            standingOf(context),
          ),
        )
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors));
    }),

  /** A file of a card, for whoever may open the card. */
  file: protectedProcedure
    .input(cardFileInputSchema)
    .output(z.instanceof(File))
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      cardFor(context, input.id)
        .then(async ({ files }) => {
          const file = files.find(({ id }) => id === input.fileId);
          if (!file) throw new CardGone(input.id);
          return new File([await readCardFile(context, input)], file.name, { type: file.mime });
        })
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Takes a file off a card and deletes it. */
  detach: protectedProcedure
    .input(cardFileInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      cardFor(context, input.id)
        .then(() => removeFromCard(context, input))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors)),
    ),
};
