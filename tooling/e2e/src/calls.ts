import { expect } from "@playwright/test";

import { rpc, type StateCookie } from "./account.ts";
import type { StackUrls } from "./stack/stack.ts";

/**
 * Has a person's message make a Bot call them. Each request waits for the Bot's answer to the last
 * one: a message sent while a reply is written joins that turn, which calls nobody a second time.
 */
export function callRequests(stack: StackUrls, botId: string, cookies: readonly StateCookie[]) {
  let asked = 0;
  const answers = async () =>
    JSON.stringify(await rpc(stack, "bots/history", { botId, limit: 40 }, cookies)).split(
      "Novogent says:",
    ).length - 1;
  return async (input: object): Promise<void> => {
    if (asked > 0)
      await expect
        .poll(answers, { timeout: 120_000, message: "the Bot is done with the last request" })
        .toBeGreaterThanOrEqual(asked);
    asked += 1;
    await rpc(
      stack,
      "bots/send",
      {
        botId,
        text: `Call me [[scenario: action notifications.callPerson|${JSON.stringify(input)}]]`,
      },
      cookies,
    );
  };
}
