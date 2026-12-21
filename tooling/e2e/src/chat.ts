import { expect, type Page } from "@playwright/test";

import { listedBots, type StateCookie } from "./account.ts";
import type { StackUrls } from "./stack/stack.ts";

/** Match the new chat to the saved Bot, including its local name when the test chose one. */
export async function createdChat(
  page: Page,
  stack: StackUrls,
  cookies: readonly StateCookie[],
  profileName?: string,
) {
  await expect(page, "the new Bot's chat opens").toHaveURL(/\/bots\/b~[a-f0-9]{32}$/, {
    timeout: 300_000,
  });
  const id = new URL(page.url()).pathname.split("/").at(-1);
  const bot = (await listedBots(stack, cookies)).find((each) => each.id === id);
  if (!bot) throw new Error("The new chat has no Bot in the company roster.");
  if (profileName !== undefined) expect(bot.profileName).toBe(profileName);
  return bot;
}

/** How long a turn still running may take to show once the history is on screen. */
const LIVE_AFTER_HISTORY_MS = 3_000;

/**
 * Opens a Bot's chat and stops a turn still running there (left by a spec that ended early, or by
 * an earlier run), so the next scenario starts at rest. A turn waiting on the person stays open in
 * Hermes after the run ends and finishes on the next message, which would answer for that message.
 */
export async function settleChat(page: Page, bot: string): Promise<void> {
  await page.goto(`/bots/${bot}`);
  await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
  // The running turn comes with the live view, which the chat reads before its history.
  await expect(page.getByRole("log")).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
  const stop = page.locator("#chat-stop");
  const running = await stop.waitFor({ state: "visible", timeout: LIVE_AFTER_HISTORY_MS }).then(
    () => true,
    () => false,
  );
  if (!running) return;
  await stop.click();
  await expect(stop).toBeHidden({ timeout: 30_000 });
}
