import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { createBot, rpc, type StateCookie } from "../../src/account.ts";
import { settleChat } from "../../src/chat.ts";
import { expect, test } from "../../src/test.ts";

// A chat continues in a new topic from one of its messages with Hermes's branch, on a Bot this run
// makes: the topic holds the chat up to that message and opens at once, its title is the
// message's and kept apart from every other title, and the chat keeps every message it had.

const tag = randomBytes(3).toString("hex");
const profileName = `brancher-${tag}`;
let testBotId: string;
const FIRST = `First ${tag}`;
const SECOND = `Second ${tag}`;
const TITLE = `Fake reply: ${FIRST}`;

test.describe.configure({ timeout: 900_000 });

const log = (page: Page) => page.getByRole("log");
const reply = (page: Page, text: string) =>
  log(page)
    .locator("article")
    .filter({ hasText: `Fake reply: ${text}` });

async function say(page: Page, text: string): Promise<void> {
  await page.locator("#composer").fill(text);
  await page.locator("#composer").press("Enter");
  await expect(reply(page, text)).toBeVisible({ timeout: 120_000 });
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
}

/** The Bot's topics with the given title, as the server lists them. */
async function titled(
  stack: Parameters<typeof rpc>[0],
  cookies: readonly StateCookie[],
  title: string,
): Promise<{ id: string; title: string | null }[]> {
  const topics = (await rpc(stack, "topics/list", { botId: testBotId }, cookies)) as {
    id: string;
    title: string | null;
  }[];
  return topics.filter((each) => each.title === title);
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  testBotId = await createBot(
    stack,
    { profileName, name: `Brancher ${tag}`, hue: 30, role: "", soul: "" },
    cookies,
  );
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
    () => undefined,
  );
});

test("a reply continues in a new topic that holds the chat up to it, and the chat keeps every message", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  await settleChat(page, testBotId);
  await say(page, FIRST);
  await say(page, SECOND);

  // From the keyboard: the first reply's action opens a topic with the chat up to that reply.
  await reply(page, FIRST).locator("[data-branch]").focus();
  await page.keyboard.press("Enter");
  await expect(page, "the new topic opens at once").toHaveURL(/[?&]topic=/, { timeout: 60_000 });
  await expect(reply(page, FIRST)).toBeVisible({ timeout: 60_000 });
  await expect(log(page).getByText(FIRST, { exact: true })).toBeVisible();
  await expect(log(page).getByText(SECOND), "nothing after the reply").toHaveCount(0);
  const topic = new URL(page.url()).searchParams.get("topic");

  const { cookies } = await owner.session();
  const first = await titled(stack, cookies, TITLE);
  expect(
    first.map((each) => each.id),
    "the topic is named after the reply",
  ).toEqual([topic]);

  // The chat it came from keeps both exchanges.
  await page.goto(`/bots/${testBotId}`);
  await expect(reply(page, SECOND)).toBeVisible({ timeout: 60_000 });
  await expect(reply(page, FIRST)).toBeVisible();
  await capture("branch-action", async (each) => {
    await each.goto(`/bots/${testBotId}`);
    await expect(reply(each, FIRST).locator("[data-branch]")).toHaveCount(1, { timeout: 60_000 });
    await reply(each, FIRST).locator("[data-branch]").focus();
  });

  // The same reply again: a second topic, numbered apart from the first.
  await reply(page, FIRST).locator("[data-branch]").click();
  await expect(page).not.toHaveURL(new RegExp(`topic=${topic}`), { timeout: 60_000 });
  await expect(page).toHaveURL(/[?&]topic=/);
  expect(await titled(stack, cookies, `${TITLE} #2`)).toHaveLength(1);
  await capture("branch-topic", async (each) => {
    await each.goto(`/bots/${testBotId}?topic=${topic}`);
    await expect(reply(each, FIRST)).toBeVisible({ timeout: 60_000 });
  });
});
