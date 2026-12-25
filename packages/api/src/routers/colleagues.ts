import { isInConversation } from "@novogent/auth/conversations";
import { readSharedOne } from "@novogent/auth/shared-conversations";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import {
  colleagueDesk,
  DueRefused,
  NoSuchColleague,
  RequestNotFound,
  TooManyRequests,
} from "../company/colleagues";
import { personProcedure, signedInProcedure } from "../index";
import {
  acceptRequestSchema,
  askColleaguesSchema,
  declineRequestSchema,
  receivedRequestSchema,
  requestRefSchema,
  sentRequestSchema,
  shareAnswerSchema,
  withdrawRequestSchema,
  type SentRequest,
} from "../schemas/colleagues";
import { participantSchema } from "../schemas/participant";

async function refused<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof RequestNotFound)
      throw new ORPCError("NOT_FOUND", { message: "No such request, or it was withdrawn." });
    if (error instanceof NoSuchColleague)
      throw new ORPCError("BAD_REQUEST", {
        message: "Somebody named has no account here. Take ids from colleagues.people.",
      });
    if (error instanceof DueRefused)
      throw new ORPCError("BAD_REQUEST", {
        message: "Pick a time from 15 minutes to 90 days from now.",
      });
    if (error instanceof TooManyRequests)
      throw new ORPCError("CONFLICT", { message: "There are too many open requests." });
    throw error;
  }
}

/**
 * A Bot learns who answered and never the words: colleagues sent those to one person, and the chat
 * the Bot writes in may have other readers.
 */
const forCaller = (isBot: boolean, request: SentRequest): SentRequest =>
  isBot
    ? { ...request, answers: request.answers.map((answer) => ({ ...answer, text: null })) }
    : request;

/**
 * Asking several colleagues for something (rung 5: Hermes hands work to Bots and keeps nothing from
 * one person to others). Each colleague accepts, changes or declines on their own device, their own
 * Bot does it in their own chat with their rights, and the author reads what they send.
 */
export const colleaguesRouter = {
  /** Everybody the person can ask, by name. */
  people: personProcedure
    .output(z.object({ people: z.array(participantSchema) }))
    .handler(async ({ context }) => ({
      people: await colleagueDesk(context.db).people(context.person.id),
    })),

  /**
   * Puts a request in each colleague's For you, with what their own Bot would do. They decide, and
   * nothing of theirs comes back before they send it. Undo it with `withdraw`.
   */
  ask: personProcedure
    .input(askColleaguesSchema)
    .output(sentRequestSchema)
    .handler(async ({ context, input }) => {
      const { id, name } = context.person;
      const { bot } = context;
      return forCaller(
        Boolean(bot),
        await refused(colleagueDesk(context.db).ask({ id, name }, input, bot?.profile ?? null)),
      );
    }),

  /** The person's own requests with where each colleague stands, the newest first. */
  sent: personProcedure
    .output(z.object({ requests: z.array(sentRequestSchema) }))
    .handler(async ({ context }) => {
      const requests = await colleagueDesk(context.db).sent(context.person.id);
      return { requests: requests.map((request) => forCaller(Boolean(context.bot), request)) };
    }),

  withdraw: personProcedure
    .input(withdrawRequestSchema)
    .output(sentRequestSchema)
    .handler(async ({ context, input: { id, withdrawn } }) =>
      forCaller(
        Boolean(context.bot),
        await refused(colleagueDesk(context.db).withdraw(context.person.id, id, withdrawn)),
      ),
    ),

  /** What colleagues asked of the person, with their own answers; the next one due first. */
  received: signedInProcedure
    .output(z.object({ requests: z.array(receivedRequestSchema) }))
    .handler(async ({ context }) => ({
      requests: await colleagueDesk(context.db).received(context.session.user.id),
    })),

  /** The person's Bot works on it, in a topic only they read. */
  accept: signedInProcedure
    .input(acceptRequestSchema)
    .output(receivedRequestSchema)
    .handler(async ({ context, input: { id, botId, topic } }) => {
      const { access, db, session } = context;
      const userId = session.user.id;
      if (
        !access.may(botId, "message") ||
        (await readSharedOne(db, topic)) ||
        !(await isInConversation(db, botId, userId, topic))
      )
        throw new ORPCError("NOT_FOUND", { message: "No such conversation." });
      return refused(colleagueDesk(db).accept(userId, id, { botId, topic }));
    }),

  /** Sends the author the person's own answer, or another in its place. */
  share: signedInProcedure
    .input(shareAnswerSchema)
    .output(receivedRequestSchema)
    .handler(({ context, input: { id, text } }) =>
      refused(colleagueDesk(context.db).share(context.session.user.id, id, text)),
    ),

  decline: signedInProcedure
    .input(declineRequestSchema)
    .output(receivedRequestSchema)
    .handler(({ context, input: { id, text } }) =>
      refused(colleagueDesk(context.db).decline(context.session.user.id, id, text)),
    ),

  /** Takes an answer or a no back; the words of an answer stay with the person as their draft. */
  takeBack: signedInProcedure
    .input(requestRefSchema)
    .output(receivedRequestSchema)
    .handler(({ context, input: { id } }) =>
      refused(colleagueDesk(context.db).takeBack(context.session.user.id, id)),
    ),
};
