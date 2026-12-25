import { randomBytes } from "node:crypto";

import { createBot, rpc } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// What a person finds again in a long chat: a conversation set back to unread keeps its dot on every
// device until it is opened.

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
  await page.locator('[data-action="mark-unread"]').click();
  await expect(mark.first()).toBeAttached({ timeout: 60_000 });

  await open();
  await expect(mark.first()).toBeAttached({ timeout: 60_000 });
  await page.goto(`/bots/${botId}?topic=${topic}`);
  await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
  await open();
  await expect(page.locator(`[data-topic-menu="${topic}"]`).first()).toBeAttached();
  await expect(mark).toHaveCount(0);
});
