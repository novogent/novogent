import { CARD_PAGE_ROWS } from "../company/card-rows";
import { bindingOf, companyBot } from "../company/identity";
import type { Person, ServerContext } from "../context";
import { botLive } from "../live/bot-live";
import { submitWhenFree } from "../live/submit";
import type { RequestChat } from "../request-card";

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
