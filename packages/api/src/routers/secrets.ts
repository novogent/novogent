import { companyBot } from "../company/identity";
import type { HermesHub } from "@novogent/hermes";

import { answerSecret, readSecretRequest, type RequestChat } from "../bot-calls";
import type { Person } from "../context";
import { signedInProcedure } from "../index";
import { botLive } from "../live/bot-live";
import { submitWhenFree } from "../live/submit";
import {
  requestCallInputSchema,
  secretOutcomeSchema,
  secretRequestSchema,
  secretSubmitInputSchema,
} from "../schemas/secret-requests";

/** How many of a chat's stored rows one read takes while a request's call is looked for. */
const PAGE_ROWS = 200;

/**
 * The chat a request (for a secret, for a scan) was made in, written to in `person`'s name after
 * the turn running there. The row is stored for all to read back: it marks the request answered,
 * and it ties the Bot's next turn to the person who answered, where a row Hermes hides would leave
 * that turn to whoever wrote the last message before it.
 */
export function requestChat(
  hub: HermesHub,
  chat: { botId: string; topic: string | null; origins: readonly string[] },
  person: Person,
): RequestChat {
  const { botId, topic, origins } = chat;
  const bot = companyBot(hub, botId);
  return {
    key: topic === null ? botId : `${botId}/${topic}`,
    origins,
    read: (cursor) => bot.history({ limit: PAGE_ROWS, topic, ...(cursor ? { cursor } : {}) }),
    tell: async (text) => {
      const options = { onBehalfOf: { id: `person:${person.id}`, name: person.name }, topic };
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
      const chat = requestChat(
        await context.hermes(input.botId),
        { botId: input.botId, topic: input.topic ?? null, origins: context.trustedOrigins },
        person,
      );
      return readSecretRequest(chat, input.callId, person);
    }),

  /** Runs the requested action with the values the person typed, and tells the Bot how it went. */
  submit: signedInProcedure
    .input(secretSubmitInputSchema)
    .output(secretOutcomeSchema)
    .handler(async ({ context, input }) => {
      const chat = requestChat(
        await context.hermes(input.botId),
        { botId: input.botId, topic: input.topic ?? null, origins: context.trustedOrigins },
        context.session.user,
      );
      return answerSecret(context, chat, { callId: input.callId, values: input.values });
    }),
};
