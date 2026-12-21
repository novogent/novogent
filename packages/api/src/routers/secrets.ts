import { bindingOf, companyBot } from "../company/identity";
import { CARD_PAGE_ROWS } from "../company/card-rows";

import { answerSecret, readSecretRequest, type RequestChat } from "../bot-calls";
import type { Person, ServerContext } from "../context";
import { signedInProcedure } from "../index";
import { botLive } from "../live/bot-live";
import { submitWhenFree } from "../live/submit";
import {
  requestCallInputSchema,
  secretOutcomeSchema,
  secretRequestSchema,
  secretSubmitInputSchema,
} from "../schemas/secret-requests";

/**
 * The chat a request (for a secret, for a scan) was made in, written to in `person`'s name after
 * the turn running there. The row is stored for all to read back: it marks the request answered,
 * and it ties the Bot's next turn to the person who answered, where a row Hermes hides would leave
 * that turn to whoever wrote the last message before it.
 */
export async function requestChat(
  context: ServerContext,
  input: { botId: string; topic?: string | null; callId: string },
  person: Person,
): Promise<RequestChat> {
  const { botId, callId } = input;
  const topic = input.topic ?? null;
  const origins = context.trustedOrigins;
  const author = { id: `person:${person.id}`, name: person.name };
  const remote = await context.installations?.remoteBinding(botId);
  if (remote) {
    const { bot, home } = remote;
    return {
      db: context.db,
      key: JSON.stringify([bot.bindingId, botId, topic]),
      connection: home.session.connection,
      origins,
      read: (cursor) => home.cardRows(bot, topic, callId, cursor),
      tell: async (text) => {
        await home.submit(bot, author, text, topic, { answer: true });
      },
    };
  }
  const hub = await context.hermes(botId);
  const bot = companyBot(hub, botId);
  return {
    db: context.db,
    key: JSON.stringify([bindingOf(hub, botId).bindingId, botId, topic]),
    origins,
    read: (cursor) => bot.history({ limit: CARD_PAGE_ROWS, topic, ...(cursor ? { cursor } : {}) }),
    tell: async (text) => {
      const options = { onBehalfOf: author, topic };
      if (botLive(hub, botId, topic).running) await bot.send(text, { ...options, queued: true });
      else await submitWhenFree(() => bot.send(text, options));
    },
  };
}

/**
 * The secrets a Bot asks a person for with its `request_secret` tool. Only a person's own device
 * calls these: the value goes from what they type into the action the request names, run with
 * their rights, and neither the Bot nor a reply ever carries it.
 */
export const secretsRouter = {
  /** The request a chat's card stands for: what it asks, and whether it still waits. */
  request: signedInProcedure
    .input(requestCallInputSchema)
    .output(secretRequestSchema)
    .handler(async ({ context, input }) => {
      const person = context.session.user;
      const chat = await requestChat(context, input, person);
      return readSecretRequest(chat, input.callId, person);
    }),

  /** Runs the requested action with the values the person typed, and tells the Bot how it went. */
  submit: signedInProcedure
    .input(secretSubmitInputSchema)
    .output(secretOutcomeSchema)
    .handler(async ({ context, input }) => {
      const chat = await requestChat(context, input, context.session.user);
      return answerSecret(context, chat, input);
    }),
};
