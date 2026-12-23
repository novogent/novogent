import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// A person deletes a topic for good from its menu after one question; it leaves both lists, and one
// the Bot still works in is refused.

const tag = randomBytes(3).toString("hex");
let botId: string;

test.describe.configure({ timeout: 600_000 });

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  botId = await createBot(
    stack,
    { profileName: `deleter-${tag}`, name: `Deleter ${tag}`, hue: 30, role: "", soul: "" },
    cookies,
  );
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
});

const question = (page: Page) => page.locator("dialog[open]");

test("a topic is deleted for good after one question, and one at work is not", async ({
  page,
  capture,
  stack,
  owner,
}) => {
  const { cookies } = await owner.session();
  const make = async (title: string) =>
    ((await rpc(stack, "topics/create", { botId, title }, cookies)) as { id: string }).id;
  const listed = async (archived: boolean) =>
    ((await rpc(stack, "topics/list", { botId, archived }, cookies)) as { id: string }[]).map(
      ({ id }) => id,
    );
  const gone = await make(`Gone ${tag}`);
  const busy = await make(`Busy ${tag}`);
  const put = await make(`Put away ${tag}`);

  const ask = async (each: Page, topic: string) => {
    await each.goto(`/bots/${botId}?topic=${topic}`);
    await each.locator('[data-menu="topics"]').first().click({ timeout: 60_000 });
    await each.locator(`[data-topic-menu="${topic}"]:visible`).last().click({ timeout: 60_000 });
    await each.locator("[data-action=delete-topic]").click();
    await expect(each.locator("[data-action=delete-topic-confirm]")).toBeVisible();
  };
  await capture("topic-delete", (each) => ask(each, gone));
  await ask(page, gone);
  await question(page).locator("[data-action=delete-topic-confirm]").click();
  await expect(page, "the deleted topic gives way to the main chat").not.toHaveURL(/topic=/, {
    timeout: 60_000,
  });
  expect([...(await listed(false)), ...(await listed(true))]).not.toContain(gone);

  // An archived one goes the same way.
  await rpc(stack, "topics/archive", { botId, topic: put, archived: true }, cookies);
  await page.goto(`/bots/${botId}`);
  await page.locator('[data-menu="topics"]').first().click({ timeout: 60_000 });
  await page.locator('[data-action="archived-topics"]:visible').first().click();
  await page.locator(`[data-delete-topic="${put}"]:visible`).first().click({ timeout: 60_000 });
  await question(page).locator("[data-action=delete-topic-confirm]").click();
  await expect.poll(() => listed(true), { timeout: 60_000 }).not.toContain(put);

  await rpc(
    stack,
    "bots/send",
    { botId, topic: busy, text: "[[scenario: plan hold]] keep working" },
    cookies,
  );
  await ask(page, busy);
  await question(page).locator("[data-action=delete-topic-confirm]").click();
  await expect(question(page).getByRole("alert")).toBeVisible({ timeout: 60_000 });
  expect(await listed(false)).toContain(busy);
  await rpc(stack, "bots/stop", { botId, topic: busy }, cookies);
});
