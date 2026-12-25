import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { createInvitationToken, newCredentials, rpc, signUp } from "../../src/account.ts";
import { settleChat } from "../../src/chat.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The small things around a reply in bora's chats of the development Hermes: the next message the
// fake model suggests after a reply (scripts/dev/fake-model.mjs), and what "@" names in a message.

const composer = (page: Page) => page.locator("#composer");

test("@ names a topic by its id in a message, and never one of another person", async ({
  page,
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const botId = fixtures.bora;
  const tag = randomBytes(3).toString("hex");
  const open = async (title: string, as: typeof cookies) =>
    ((await rpc(stack, "topics/create", { botId, title }, as)) as { id: string }).id;
  const mine = await open(`Lisbon ${tag}`, cookies);
  const name = `Second ${tag}`;
  const rights = { message: true, share: false, assign: false, manage: false };
  const token = await createInvitationToken(stack, cookies, name, [{ botId, rights }]);
  const second = await signUp(stack, newCredentials(name), token);
  await open(`Lisbon private ${tag}`, second);

  await settleChat(page, botId);
  await composer(page).focus();
  await page.keyboard.type("As we said in @Lisb");
  const list = page.locator("[data-at-list]");
  const topics = list.locator('[data-at="topic"]');
  await expect(topics.filter({ hasText: `Lisbon ${tag}` })).toBeVisible({ timeout: 30_000 });
  await expect(list).not.toContainText("private");
  await topics.filter({ hasText: `Lisbon ${tag}` }).click();
  await expect(composer(page)).toContainText(`As we said in Lisbon ${tag}`);
  await expect(page.locator('[data-thing-chip="topic"]')).toHaveCount(1);
  await composer(page).press("Enter");
  const sent = page.locator('[data-sent-thing="topic"] a').last();
  await expect(sent).toHaveAttribute("href", new RegExp(mine), { timeout: 60_000 });

  // The second person's own list has their topic and not the owner's.
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    storageState: { cookies: second, origins: [] },
  });
  try {
    const other = await context.newPage();
    await other.goto(`/bots/${botId}`);
    await expect(composer(other)).toBeVisible({ timeout: 60_000 });
    await composer(other).focus();
    await other.keyboard.type("See @Lisb");
    const theirs = other.locator('[data-at-list] [data-at="topic"]');
    await expect(theirs).toHaveCount(1, { timeout: 30_000 });
    await expect(theirs).toContainText("private");
  } finally {
    await context.close();
  }
});

test("a finished reply suggests the next message, which Tab puts in the box and never sends", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  try {
    await page.goto("/settings/profile");
    const on = page.locator("#settings-suggest-next").getByRole("switch");
    await expect(on).toHaveAttribute("aria-checked", "false", { timeout: 30_000 });
    await on.click();
    await expect(on).toHaveAttribute("aria-checked", "true");

    await settleChat(page, fixtures.bora);
    await composer(page).fill("Write the summary");
    await composer(page).press("Enter");
    const use = page.locator('[data-action="use-suggestion"]');
    await expect(use).toBeVisible({ timeout: 90_000 });
    const said = await page.locator('[data-role="user"]').count();
    await composer(page).focus();
    await page.keyboard.press("Tab");
    await expect(composer(page)).toHaveText("Now send it to the team");
    await expect(use).toHaveCount(0);
    expect(await page.locator('[data-role="user"]').count()).toBe(said);
    await composer(page).fill("");
  } finally {
    await rpc(stack, "settings/setAppearance", { suggestNext: false }, cookies);
  }
});
