import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// A Bot reacts to a person's message through the plugin's react_with_emoji on the development
// Hermes, and the next turn tells it, once, of the reaction the person gave its reply. Each
// reaction shows at once on every tab that has the chat open: the Bot's while its reply is still
// being written, the person's without a reload. A Bot made here has the plugin; the spec deletes
// it at the end.

test.describe.configure({ timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const profileName = `mood-${tag}`;
let testBotId: string;
const ROCKET = String.fromCodePoint(0x1f680);

const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
const busy = (page: Page) => log(page).locator('article[aria-busy="true"]');
const answered = (page: Page) =>
  log(page).locator("article", { hasText: "The reaction says:" }).last();
const reactButton = (page: Page) =>
  answered(page).getByRole("button", { name: /^(React|Tepki ver)$/ });

async function write(page: Page, text: string): Promise<void> {
  await composer(page).fill(text);
  await composer(page).press("Enter");
  await expect(log(page).getByText(text, { exact: true }).last()).toBeVisible();
}

async function say(page: Page, text: string): Promise<void> {
  await write(page, text);
  await expect(busy(page)).toHaveCount(0, { timeout: 120_000 });
}

async function openChat(page: Page): Promise<void> {
  await page.goto(`/bots/${testBotId}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
}

test("reactions show at once on every open chat, and the Bot hears the person's on its next turn", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  testBotId = await createBot(
    stack,
    { profileName, name: `Mood ${tag}`, hue: 140, role: "", soul: "" },
    cookies,
  );
  const other = await page.context().newPage();
  try {
    await openChat(page);
    await openChat(other);

    // The Bot's reaction lands on the message while its reply is still being written, in both tabs.
    const held = "We shipped it [[scenario: react 1F680 hold]]";
    await write(page, held);
    for (const each of [page, other]) {
      const message = log(each).locator('[data-role="user"]', { hasText: held });
      await expect(message.locator('[data-reaction="other"]')).toHaveText(ROCKET, {
        timeout: 60_000,
      });
    }
    await expect(busy(page)).toHaveCount(1);
    await page.locator("#chat-stop").click();
    await expect(busy(page)).toHaveCount(0, { timeout: 100_000 });

    const asked = "We shipped it [[scenario: react 1F680]]";
    await say(page, asked);
    await expect(answered(page)).toContainText('"success": true');
    const message = log(page).locator('[data-role="user"]', { hasText: asked });
    await expect(message.locator('[data-reaction="other"]')).toHaveText(ROCKET);

    // The person reacts to the Bot's reply; the other tab shows it without a reload.
    await expect(answered(other)).toBeVisible({ timeout: 60_000 });
    await reactButton(page).click({ timeout: 60_000 });
    const quick = page
      .getByRole("dialog", { name: /^(React|Tepki ver)$/ })
      .locator("button[aria-pressed]")
      .first();
    const picked = (await quick.textContent()) ?? "";
    await quick.click();
    const mine = (each: Page) => answered(each).locator('[data-reaction="mine"]');
    await expect(mine(page)).toHaveText(picked);
    await expect(mine(other)).toHaveText(picked, { timeout: 10_000 });

    // Taking it off shows in the other tab too, and so does giving it again.
    await mine(page).locator("button").click();
    await expect(mine(other)).toHaveCount(0, { timeout: 10_000 });
    await reactButton(page).click();
    await quick.click();
    await expect(mine(other)).toHaveText(picked, { timeout: 10_000 });

    // The Bot reads the person's reaction with the next message, once.
    await say(page, "What did I think? [[scenario: reacted]]");
    await expect(log(page).locator("article", { hasText: "I was told:" }).last()).toContainText(
      `[The user reacted ${picked} to your message: "The reaction says:`,
    );
    await say(page, "And now? [[scenario: reacted]]");
    await expect(log(page).locator("article").last()).toContainText("I was told of no reaction.");
  } finally {
    await other.close();
    await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
      () => undefined,
    );
  }
});
