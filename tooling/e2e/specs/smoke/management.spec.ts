import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import {
  createBot,
  createInvitationToken,
  newCredentials,
  Refused,
  rpc,
  signUp,
} from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// One Bot, a person who manages it and one who talks with it, each on the Bot's own pages: the
// manager's saved role is there on reopening and its chat is not, the other person finds the chat
// and no setting, and a save after the right is gone keeps what was saved and says why.

test.describe.configure({ timeout: 240_000 });

const tag = randomBytes(3).toString("hex");
const TALKS = { message: true, share: false, assign: false, manage: false };
const MANAGES = { message: false, share: false, assign: false, manage: true };

const role = (page: Page) => page.locator('main #look input[name="role"]');
const save = (page: Page) => page.locator('main button[name="save"]');
const tiles = (page: Page) => page.locator("main nav li a");

test("a manager saves a Bot's settings without its chat, and a person with its chat finds no setting", async ({
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const botId = await createBot(
    stack,
    { profileName: `desk-${tag}`, name: `Desk ${tag}`, hue: 190, role: "First role", soul: "" },
    cookies,
  );
  const join = async (name: string, rights: typeof TALKS) => {
    const token = await createInvitationToken(stack, cookies, name, [{ botId, rights }]);
    const session = await signUp(stack, newCredentials(name), token);
    const context = await browser.newContext({
      baseURL: stack.web,
      serviceWorkers: "block",
      viewport: { width: 390, height: 844 },
      storageState: { cookies: session, origins: [] },
    });
    return { session, context, page: await context.newPage() };
  };
  const manager = await join(`Manager ${tag}`, MANAGES);
  const talker = await join(`Talker ${tag}`, TALKS);
  try {
    const page = manager.page;
    await page.goto(`/bots/${botId}/about`);
    await expect(role(page)).toHaveValue("First role", { timeout: 60_000 });
    await expect(page.locator(`main a[href="/bots/${botId}"]`)).toHaveCount(0);
    await expect(tiles(page), "connections, passwords, abilities and messaging").toHaveCount(4);
    await expect(page.locator("main #bot-delete")).toHaveCount(0);
    await role(page).fill("Second role");
    await save(page).click();
    await expect(save(page)).toHaveCount(0, { timeout: 60_000 });
    await page.reload();
    await expect(role(page)).toHaveValue("Second role", { timeout: 60_000 });
    await page.goto(`/bots/${botId}`);
    await expect(page.locator("[data-chat-not-given]")).toBeVisible();
    await page.goto(`/bots/${botId}/memory`);
    await expect(page.locator('[data-not-given="owner"]')).toBeVisible();

    const other = talker.page;
    await other.goto(`/bots/${botId}/about`);
    await expect(other.locator(`main a[href="/bots/${botId}"]`)).toBeVisible({ timeout: 60_000 });
    await expect(tiles(other), "its computer alone").toHaveCount(1);
    await expect(role(other)).toHaveCount(0);
    await other.goto(`/bots/${botId}/abilities`);
    await expect(other.locator('[data-not-given="manage"]')).toBeVisible();
    const direct = rpc(stack, "botAdmin/update", { botId, role: "Third role" }, talker.session);
    await expect(direct).rejects.toBeInstanceOf(Refused);

    // The page stays open while an owner takes the right: the save is refused and says so.
    await page.goto(`/bots/${botId}/about`);
    await role(page).fill("Fourth role");
    await expect(save(page)).toBeEnabled();
    const { grants } = (await rpc(stack, "botAccess/state", undefined, cookies)) as {
      grants: { userId: string; botId: string; rights: typeof MANAGES }[];
    };
    const userId = grants.find(
      (each) => each.botId === botId && each.rights.manage && !each.rights.message,
    )?.userId;
    await rpc(stack, "botAccess/set", { userId, botId, rights: TALKS, expected: MANAGES }, cookies);
    await expect(page.locator(`main a[href="/bots/${botId}"]`)).toBeVisible();
    await expect(role(page), "the unsaved words stay").toHaveValue("Fourth role");
    await save(page).click();
    await expect(page.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
    const kept = (await rpc(stack, "botAdmin/get", { botId }, cookies)) as {
      bot: { description: string | null };
    };
    expect(kept.bot.description).toBe("Second role");
  } finally {
    await manager.context.close();
    await talker.context.close();
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
  }
});
