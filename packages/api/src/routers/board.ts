import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { botsBehind, standingOf } from "../access/authority";
import { boardFor } from "../access/filters";
import { CardGone, CardRefused, CheckRefused, LinkRefused } from "../company/board";
import { LinesDiffer, reportCheck } from "../company/card-checks";
import { restartsOf, sendBack, undoSendBack } from "../company/card-returns";
import { firstTime } from "../company/first-time";
import {
  assignCard,
  attachToCard,
  commentCard,
  createCompanyCard,
  editCard,
  linkCard,
  companyBoard,
  cardFor,
  linksFor,
  readCardFile,
  removeFromCard,
  unlinkCard,
} from "../company/company-board";
import { archivedCards } from "../company/finished-cards";
import { changeCards, moveSeen, undoCards } from "../company/many-cards";
import { changeTask, RunNotStopped } from "../company/task-changes";
import { uploadName } from "../files/upload-names";
import { protectedProcedure, signature, signedInProcedure } from "../index";
import {
  archivedCardsSchema,
  assignCardInputSchema,
  boardSchema,
  CARD_MAX_FILE_BYTES,
  cardFileInputSchema,
  cardLinkInputSchema,
  cardViewSchema,
  changeTaskInputSchema,
  commentCardInputSchema,
  createCardInputSchema,
  editCardInputSchema,
  firstTimeSchema,
  moveCardInputSchema,
  reportCheckInputSchema,
  restartsSchema,
  sendBackInputSchema,
} from "../schemas/board";
import { botIdSchema } from "../schemas/bots";
import { cardIdSchema } from "../schemas/hub";
import {
  changeCardsInputSchema,
  changedCardsSchema,
  undoCardsInputSchema,
  undoneCardsSchema,
} from "../schemas/many-cards";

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

/** Why a Bot cannot be the one that checks the card, on top of a refused change. */
const checkErrors = {
  ...cardErrors,
  /** It does the work itself. */
  CHECK_SELF: { status: 409, message: "The Bot that does the work cannot check it." },
  /** It is on another computer than the card. */
  CHECK_ELSEWHERE: {
    status: 409,
    message: "The Bot that checks a card must be on the same computer as the card.",
  },
  /** No line says what done means. */
  CHECK_LINES: { status: 409, message: "A check needs at least one line of what done means." },
  /** The change comes from the Bot whose work it is, or from one that acts for it. */
  CHECK_OWN: {
    status: 409,
    message:
      "The Bot at work on a card, or one it asked, changes neither its check nor what done means. Say in a comment on the card what should change and why: a person changes it on the card.",
  },
} as const;
const CHECK_CODES = {
  self: "CHECK_SELF",
  elsewhere: "CHECK_ELSEWHERE",
  lines: "CHECK_LINES",
  own: "CHECK_OWN",
} as const;
type CheckCode = (typeof CHECK_CODES)[keyof typeof CHECK_CODES];

/** Why a changed task does not start again, on top of a refused change. */
const taskErrors = {
  ...checkErrors,
  /** The new words are kept, and the Bot still works on the old ones. */
  RUN_NOT_STOPPED: {
    status: 409,
    message: "The task was changed, but the run on the old version could not be stopped.",
  },
} as const;

/** Who a change is written down for, and whose rights a card started by it runs with. */
const askingOf = (context: Parameters<typeof signature>[0] & Parameters<typeof standingOf>[0]) => ({
  actor: context.actor,
  name: signature(context),
  asker: standingOf(context),
  bots: botsBehind(context),
});

/** A board refusal as the error a client acts on. */
function refusal(
  error: unknown,
  errors: { CARD_REFUSED: () => Error } & Partial<Record<LinkCode | CheckCode, () => Error>>,
): never {
  if (error instanceof CardGone) throw new ORPCError("NOT_FOUND");
  if (error instanceof CheckRefused)
    throw (errors[CHECK_CODES[error.reason]] ?? errors.CARD_REFUSED)();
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

  /** The archived cards whose title or result holds the words, newest first. */
  archive: protectedProcedure
    .input(z.object({ query: z.string().trim().max(200).default("") }))
    .output(archivedCardsSchema)
    .handler(({ context, input }) => archivedCards(context, input.query)),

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
    .errors({ ...linkErrors, ...checkErrors })
    .handler(({ context, input, errors }) => {
      if (input.botId) context.access.require(input.botId, "assign");
      if (input.checkedBy) context.access.require(input.checkedBy, "assign");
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
      moveSeen(context, input.id, input, askingOf(context))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Moves, gives or archives several cards; one that does not take the change is skipped. */
  changeMany: protectedProcedure
    .input(changeCardsInputSchema)
    .output(changedCardsSchema)
    .handler(({ context, input }) => {
      const { change } = input;
      if (change.kind === "give" && change.botId) context.access.require(change.botId, "assign");
      return changeCards(context, input, askingOf(context));
    }),

  /** Takes such a change back on every card that did not change since. */
  undoMany: protectedProcedure
    .input(undoCardsInputSchema)
    .output(undoneCardsSchema)
    .handler(({ context, input }) => undoCards(context, input, askingOf(context))),

  /** How often a Bot's work was accepted the first time this month, and what came back. */
  firstTime: protectedProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(firstTimeSchema)
    .handler(({ context, input }) => firstTime(context, input.botId)),

  /** The later cards that start over when this finished one is sent back; asked before it is. */
  restarts: protectedProcedure
    .input(z.object({ id: cardIdSchema }))
    .output(restartsSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      cardFor(context, input.id)
        .then(() => restartsOf(context, input.id))
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Sends a finished card back to the Bot that did it, with what is wrong; `undoSendBack` undoes it. */
  sendBack: protectedProcedure
    .input(sendBackInputSchema)
    .output(cardViewSchema)
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      cardFor(context, input.id)
        .then(() => sendBack(context, input, askingOf(context)))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Puts a card sent back, and the finished ones that started over with it, back to done. */
  undoSendBack: protectedProcedure
    .input(z.object({ id: cardIdSchema }))
    .output(z.object({ card: cardViewSchema, left: z.number().int().nonnegative().nullable() }))
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      cardFor(context, input.id)
        .then(() => undoSendBack(context, input.id, signature(context), botsBehind(context)))
        .then(async ({ card, left }) => ({ card: await linksFor(context, card), left }))
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Gives a card to another Bot, or to nobody. */
  assign: protectedProcedure
    .input(assignCardInputSchema)
    .output(cardViewSchema)
    .errors(checkErrors)
    .handler(({ context, input, errors }) => {
      if (input.botId) context.access.require(input.botId, "assign");
      return cardFor(context, input.id)
        .then(() => assignCard(context, input, standingOf(context), botsBehind(context)))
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

  /** Renames a card, changes what it asks for, what done means, who checks it or how soon it starts. */
  edit: protectedProcedure
    .input(editCardInputSchema)
    .output(cardViewSchema)
    .errors(checkErrors)
    .handler(({ context, input, errors }) => {
      if (input.checkedBy) context.access.require(input.checkedBy, "assign");
      return cardFor(context, input.id)
        .then(() => editCard(context, input, standingOf(context), botsBehind(context)))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => refusal(error, errors));
    }),

  /**
   * Changes what a task asks for while a Bot works on it: the run ends, the card keeps both
   * versions and goes back up next. A task that is not running only takes the new words.
   */
  changeTask: protectedProcedure
    .input(changeTaskInputSchema)
    .output(cardViewSchema)
    .errors(taskErrors)
    .handler(({ context, input, errors }) => {
      if (input.checkedBy) context.access.require(input.checkedBy, "assign");
      return cardFor(context, input.id)
        .then(() => changeTask(context, input, askingOf(context)))
        .then((card) => linksFor(context, card))
        .catch((error: unknown) => {
          if (error instanceof RunNotStopped) throw errors.RUN_NOT_STOPPED();
          return refusal(error, errors);
        });
    }),

  /**
   * Keeps what the Bot that checks a card found, while Hermes runs its check, and answers with what
   * the Bot does next. Nobody else reports one.
   */
  reportCheck: protectedProcedure
    .input(reportCheckInputSchema)
    .output(z.object({ round: z.number().int(), passed: z.boolean(), next: z.string() }))
    .errors(cardErrors)
    .handler(({ context, input, errors }) =>
      cardFor(context, input.id)
        .then(() => {
          const { actor } = context;
          if (actor.kind !== "bot") throw new CardRefused(input.id);
          return reportCheck(context, actor.id, input);
        })
        .catch((error: unknown) => {
          if (error instanceof LinesDiffer)
            throw new ORPCError("BAD_REQUEST", { message: error.message });
          return refusal(error, errors);
        }),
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
