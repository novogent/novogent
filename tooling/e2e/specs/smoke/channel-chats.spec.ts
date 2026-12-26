import type { Page, Route } from "@playwright/test";

import { busy } from "../../src/controls.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A Bot's conversations in messaging apps (/bots/$botId/conversations), with ada of the development
// Hermes. No messaging app is connected there, so the answers are given at the network level; who
// may read what is tested in packages/api and the reading of Hermes's store in hermes-plugin.

const LIST = /\/rpc\/channelChats\/list/;
const READ = /\/rpc\/channelChats\/read/;
const SEARCH = /\/rpc\/channelChats\/search/;

const answer = (route: Route, json: unknown, status = 200) =>
  route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ json }) });

const at = Date.now() - 5 * 60_000;
const peer = {
  id: "wa_1",
  platform: "whatsapp",
  group: false,
  name: "Deniz Kaya",
  link: "https://wa.me/15550100100",
};
const chat = {
  ...peer,
  mine: false,
  at,
  last: { from: "bot", text: "Yes, until six." },
};
const message = (id: string, from: "them" | "bot", text: string) => ({
  id,
  from,
  name: null,
  text,
  at,
  files: [],
});
const messages = [
  message("1", "them", "Are you **open** today?"),
  message("2", "bot", "Yes, until six."),
];

async function mock(page: Page, more: { gone?: boolean } = {}): Promise<{ say: () => void }> {
  const now = [...messages];
  await page.route(LIST, (route) =>
    answer(route, { chats: [chat], closed: ["telegram"], next: null }),
  );
  await page.route(READ, (route) =>
    more.gone
      ? answer(route, { defined: true, code: "GONE", status: 410, message: "gone" }, 410)
      : answer(route, { chat, messages: now, cursor: null }),
  );
  await page.route(SEARCH, (route) =>
    answer(route, {
      found: [{ chat: peer, from: "them", parts: [{ text: "open", match: true }], at }],
    }),
  );
  return { say: () => now.push(message("3", "them", "Thank you")) };
}

const list = () => `/bots/${fixtures.ada}/conversations`;

test("a Bot's page has no row for conversations elsewhere while there are none", async ({
  page,
}) => {
  await page.goto(`/bots/${fixtures.ada}/about`);
  await expect(page.locator("#bot-following")).toBeVisible({ timeout: 60_000 });
  await expect(busy(page)).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator("#bot-conversations")).toHaveCount(0);
});

test("a conversation in a messaging app is listed, found and read without a message box", async ({
  page,
  capture,
}) => {
  const talk = await mock(page);
  await page.goto(`/bots/${fixtures.ada}/about`);
  await page.locator("#bot-conversations").click({ timeout: 60_000 });
  await expect(page).toHaveURL(new RegExp(`${list()}$`));
  await expect(page.locator("#conversations li")).toHaveCount(1);
  await expect(page.locator("[data-closed]")).toBeVisible();
  await capture("conversations", async (each) => {
    await mock(each);
    await each.goto(list());
    await expect(each.locator("#conversations li")).toHaveCount(1, { timeout: 60_000 });
  });

  await page.getByRole("searchbox").fill("open");
  const found = page.locator("#conversations-found a");
  await expect(found.locator("mark")).toHaveText("open");
  await found.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${list()}/wa_1$`));

  const theirs = page.locator('#conversation [data-from="them"]');
  await expect(theirs).toHaveCount(1);
  await expect(theirs, "what others write is drawn as they typed it").toContainText("**open**");
  await expect(page.locator('#conversation [data-from="bot"]')).toHaveCount(1);
  await expect(page.locator("textarea, [contenteditable=true]")).toHaveCount(0);
  await expect(page.locator("#conversation-where a")).toHaveAttribute("href", peer.link);
  await capture("conversation", async (each) => {
    await mock(each);
    await each.goto(`${list()}/wa_1`);
    await expect(each.locator("#conversation [data-from]")).toHaveCount(2, { timeout: 60_000 });
  });

  talk.say();
  await expect(theirs, "a new message appears while it is open").toHaveCount(2, {
    timeout: 20_000,
  });
});

test("a conversation Hermes deleted says it is no longer stored", async ({ page }) => {
  await mock(page, { gone: true });
  await page.goto(`${list()}/wa_1`);
  await expect(page.locator("#conversation-gone")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#conversation-where")).toHaveCount(0);
});
