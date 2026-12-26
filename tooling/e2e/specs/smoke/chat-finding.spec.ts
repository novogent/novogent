import { randomBytes } from "node:crypto";

import { createBot, rpc } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// What a person finds again in a long chat: a conversation set back to unread keeps its dot on every
// device until it is opened, and a message comes back under For you at the time they asked for. Their own messages and the
// chat's links are listed beside it, each leading to its place.

const tag = randomBytes(3).toString("hex");
let botId: string;

test.describe.configure({ timeout: 600_000 });

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  botId = await createBot(
    stack,
    { profileName: `finder-${tag}`, name: `Finder ${tag}`, hue: 200, role: "", soul: "" },
    cookies,
  );
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
});

test("a message comes back under For you when it was asked for, and leads to itself", async ({
  page,
  stack,
  owner,
}) => {
  const { cookies } = await owner.session();
  await page.goto(`/bots/${botId}`);
  const words = `Compare the two offers ${tag}`;
  await page.locator("#composer").fill(words, { timeout: 60_000 });
  await page.keyboard.press("Enter");
  const message = page.locator('[data-role="user"]', { hasText: words }).last();
  // The menu names the message's stored row, which the reply's end brings.
  const menu = message.locator('[data-message-menu]:not([data-message-menu=""])');
  await expect(menu).toBeAttached({ timeout: 120_000 });
  await message.hover();
  await menu.click();
  await page.locator('[data-action="remind"]').click();
  await page.locator('[data-remind="hour"]').click();

  await page.goto("/waiting");
  await expect(page.locator("[data-reminders-ahead]")).toBeVisible({ timeout: 60_000 });
  const { reminders } = (await rpc(stack, "reminders/list", undefined, cookies)) as {
    reminders: { id: string; text: string }[];
  };
  const kept = reminders.find(({ text }) => text === words);
  if (!kept) throw new Error("The reminder was not kept.");
  await rpc(stack, "reminders/move", { id: kept.id, remindAt: Date.now() + 3000 }, cookies);
  const card = page.locator(`[data-reminder="${kept.id}"]`);
  await expect(card).toContainText(words, { timeout: 60_000 });
  await card.locator('[data-action="show-in-chat"]').click();
  await expect(page.locator('[data-role="user"]', { hasText: words }).last()).toBeVisible({
    timeout: 60_000,
  });

  await page.goto("/waiting");
  await card.locator('[data-action="reminder-done"]').click({ timeout: 60_000 });
  await expect(card).toHaveCount(0);
});

test("the person's messages and the chat's links are listed beside the chat and lead to their place", async ({
  page,
}) => {
  await page.goto(`/bots/${botId}`);
  const words = `Read https://example.test/offer-${tag} first`;
  await page.locator("#composer").fill(words, { timeout: 60_000 });
  await page.keyboard.press("Enter");
  const message = page.locator('[data-role="user"]', { hasText: words }).last();
  await expect(message.locator('[data-message-menu]:not([data-message-menu=""])')).toBeAttached({
    timeout: 120_000,
  });
  const row = await message.getAttribute("data-row");
  const panel = page.locator("aside[data-chat-panel]");
  if (!(await panel.isVisible())) await page.locator('[data-tool="panel"]').click();
  await panel.locator('[data-panel-tab="asked"]').click();
  await panel.locator(`[data-asked-row="${row}"]`).click({ timeout: 60_000 });
  await expect(message).toBeInViewport();

  await panel.locator('[data-panel-tab="finds"]').click();
  const links = panel.locator('[data-finds-group="links"]');
  await expect(links).toContainText(`offer-${tag}`, { timeout: 60_000 });
  await links.locator("[data-finds-show]").first().click();
  await expect(page.locator("[data-row]", { hasText: `offer-${tag}` }).last()).toBeInViewport();
});

test("a saved message fills the box from the list and from a slash, and sends nothing", async ({
  page,
}) => {
  await page.goto(`/bots/${botId}`);
  const words = `Check the tone of ${tag}`;
  const box = page.locator("#composer");
  await box.fill(words, { timeout: 60_000 });
  await page.locator('[data-composer="add"]').click();
  await page.locator('[data-composer="save-this"]').click();
  await box.fill("");
  await page.locator('[data-composer="add"]').click();
  await page.locator('[data-composer="saved"]').click();
  await page.locator("[data-saved]", { hasText: words }).click({ timeout: 60_000 });
  await expect(box).toContainText(words);

  await box.fill(`/${tag}`);
  await page.locator('[role="option"]', { hasText: words }).click();
  await expect(box).toContainText(words);
  await expect(page.locator('[data-role="user"]', { hasText: words })).toHaveCount(0);
  await box.fill("");
});

test("a topic marked as unread stays marked after a reload and until it is opened", async ({
  page,
  stack,
  owner,
}) => {
  const { cookies } = await owner.session();
  const { id: topic } = (await rpc(
    stack,
    "topics/create",
    { botId, title: `Later ${tag}` },
    cookies,
  )) as { id: string };
  const open = async () => {
    await page.goto(`/bots/${botId}`);
    await page.locator('[data-menu="topics"]').first().click({ timeout: 60_000 });
  };
  const mark = page.locator(`[data-topic-unread="${topic}"]`);
  await open();
  await page.locator(`[data-topic-menu="${topic}"]:visible`).last().click({ timeout: 60_000 });
  // The page writes a mark behind what it shows, so leaving it waits until the server has the mark.
  const written = (call: string) =>
    page.waitForResponse(
      (response) =>
        response.url().includes(`/rpc/seen/${call}`) &&
        response.ok() &&
        (response.request().postData() ?? "").includes(topic),
      { timeout: 60_000 },
    );
  const marked = written("unread");
  await page.locator('[data-action="mark-unread"]').click();
  await expect(mark.first()).toBeAttached({ timeout: 60_000 });
  await marked;

  await open();
  await expect(mark.first()).toBeAttached({ timeout: 60_000 });
  const read = written("read");
  await page.goto(`/bots/${botId}?topic=${topic}`);
  await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
  await read;
  await open();
  await expect(page.locator(`[data-topic-menu="${topic}"]`).first()).toBeAttached();
  await expect(mark).toHaveCount(0);
});
