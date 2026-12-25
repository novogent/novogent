import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// A person deletes a topic from its menu without a question; it leaves both lists, comes back by
// Undo or from the Deleted page, goes for good after one question, and one the Bot still works in is
// refused.

interface TopicRow {
  id: string;
  running: boolean;
  messages: number;
}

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

test("a deleted topic comes back or goes for good, and one at work is not deleted", async ({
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
  // A topic nothing was said in has nothing to bring back.
  const say = (topic: string) =>
    rpc(stack, "bots/send", { botId, topic, text: "Keep this in mind" }, cookies);
  await say(gone);
  await say(put);
  const quiet = async (topic: string) =>
    ((await rpc(stack, "topics/list", { botId }, cookies)) as TopicRow[]).some(
      (each) => each.id === topic && !each.running && each.messages > 1,
    );
  for (const topic of [gone, put])
    await expect.poll(() => quiet(topic), { timeout: 120_000 }).toBe(true);

  const ask = async (each: Page, topic: string) => {
    await each.goto(`/bots/${botId}?topic=${topic}`);
    await each.locator('[data-menu="topics"]').first().click({ timeout: 60_000 });
    await each.locator(`[data-topic-menu="${topic}"]:visible`).last().click({ timeout: 60_000 });
    await expect(each.locator("[data-action=delete-topic]")).toBeVisible();
  };
  await capture("topic-delete", (each) => ask(each, gone));
  const remove = async (topic: string) => {
    await ask(page, topic);
    await page.locator("[data-action=delete-topic]").click();
  };
  await remove(gone);
  await expect(page, "the deleted topic gives way to the main chat").not.toHaveURL(/topic=/, {
    timeout: 60_000,
  });
  expect([...(await listed(false)), ...(await listed(true))]).not.toContain(gone);
  const notice = page.locator("[data-sonner-toast]").filter({ hasText: `Gone ${tag}` });
  await notice.locator("button[data-action]").first().click();
  await expect.poll(() => listed(false), { timeout: 60_000 }).toContain(gone);

  // From the Deleted page: restored from its row, then gone for good after the one question.
  const row = page.locator('[id^="deleted-"]').filter({ hasText: `Gone ${tag}` });
  const open = async (each: Page) => {
    await each.goto("/settings/deleted");
    await expect(each.locator('[id^="deleted-"]').filter({ hasText: `Gone ${tag}` })).toBeVisible({
      timeout: 60_000,
    });
  };
  await remove(gone);
  await expect.poll(() => listed(false), { timeout: 60_000 }).not.toContain(gone);
  await capture("deleted", open);
  await open(page);
  await row.locator("[data-action=restore-deleted]").click();
  await expect(row).toHaveCount(0, { timeout: 60_000 });
  expect(await listed(false)).toContain(gone);

  await remove(gone);
  await expect.poll(() => listed(false), { timeout: 60_000 }).not.toContain(gone);
  await open(page);
  await row.locator("[data-action=deleted-options]").click();
  await page.locator("[data-action=purge-deleted]").click();
  await question(page).locator("[data-action=purge-deleted-confirm]").click();
  await expect(row).toHaveCount(0, { timeout: 60_000 });

  // An archived one goes the same way.
  await rpc(stack, "topics/archive", { botId, topic: put, archived: true }, cookies);
  await page.goto(`/bots/${botId}`);
  await page.locator('[data-menu="topics"]').first().click({ timeout: 60_000 });
  await page.locator('[data-action="archived-topics"]:visible').first().click();
  await page.locator(`[data-delete-topic="${put}"]:visible`).first().click({ timeout: 60_000 });
  await expect.poll(() => listed(true), { timeout: 60_000 }).not.toContain(put);

  await rpc(
    stack,
    "bots/send",
    { botId, topic: busy, text: "[[scenario: plan hold]] keep working" },
    cookies,
  );
  await remove(busy);
  await expect(page.locator('[data-sonner-toast][data-type="error"]')).toBeVisible({
    timeout: 60_000,
  });
  expect(await listed(false)).toContain(busy);
  await rpc(stack, "bots/stop", { botId, topic: busy }, cookies);
});
