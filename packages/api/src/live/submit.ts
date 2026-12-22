import { companyBot } from "../company/identity";
import type { Author, HermesHub } from "@novogent/hermes";

import { botLive } from "./bot-live";

/** Hermes refuses a message while it still finishes the turn before it. */
export const BUSY = /4009|session[ _]busy/i;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Sends one message, trying again while Hermes still finishes the turn before it. */
export async function submitWhenFree(send: () => Promise<unknown>): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await send();
      return;
    } catch (error) {
      if (!BUSY.test(error instanceof Error ? error.message : String(error)) || attempt >= 10) {
        throw error;
      }
      await wait(500);
    }
  }
}

/**
 * Starts a turn in one chat of a Bot (`topic`, or its Bot Chat) with the server's own words, after
 * the turn running there now.
 * `onBehalfOf` runs it with that person's rights; `hidden` stores no message of theirs for it, and
 * a turn with no stored message runs with no person's rights.
 */
export async function sendToChat(
  hub: HermesHub,
  { botId, topic }: { botId: string; topic: string | null },
  text: string,
  given: { onBehalfOf?: Author; hidden?: boolean } = {},
): Promise<void> {
  const options = topic ? { ...given, topic } : given;
  const bot = companyBot(hub, botId);
  if (botLive(hub, botId, topic).running) await bot.send(text, { ...options, queued: true });
  else await submitWhenFree(() => bot.send(text, options));
}
