import { randomBytes } from "node:crypto";

import { createBot } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// Messages of a chat taken elsewhere: a reply becomes a task that leads back to it, and a range of
// messages goes to another Bot as one copy in a new topic.

const tag = randomBytes(3).toString("hex");
const other = `Taker ${tag}`;
let botId: string;
let otherId: string;

test.describe.configure({ timeout: 600_000 });

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  const make = (profileName: string, name: string) =>
    createBot(stack, { profileName, name, hue: 120, role: "", soul: "" }, cookies);
  botId = await make(`giver-${tag}`, `Giver ${tag}`);
  otherId = await make(`taker-${tag}`, other);
});

test("a range goes to another Bot, a reply becomes a task that leads back", async ({ page }) => {
  await page.goto(`/bots/${botId}`);
  const words = `Book the hall ${tag}`;
  await page.locator("#composer").fill(words, { timeout: 60_000 });
  await page.keyboard.press("Enter");
  const asked = page.locator('[data-role="user"]', { hasText: words }).first();
  const reply = page.locator("article[data-entry]", { hasText: words }).last();
  const menuOf = (message: typeof asked) =>
    message.locator('[data-message-menu]:not([data-message-menu=""])');
  await expect(menuOf(reply)).toBeVisible({ timeout: 120_000 });

  await asked.hover();
  await menuOf(asked).click({ timeout: 60_000 });
  await page.locator('[data-action="take-select"]').click();
  await expect(page.locator('[data-take][aria-checked="true"]')).toHaveCount(1);
  await menuOf(reply).click();
  await page.locator('[data-action="take-range"]').click();
  await expect(page.locator('[data-take][aria-checked="true"]')).toHaveCount(2);

  await page.locator('[data-action="take-send"]').click();
  await expect(page.locator("[data-taken]")).toHaveCount(2);
  await page.locator(`[data-take-who="${otherId}"]`).click();
  await page.locator("dialog[open] textarea").fill(`Please check ${tag}`);
  await page.locator('[data-action="take-submit"]').click();
  const landed = page.locator(`[data-taken-to="${otherId}"][data-state="done"]`);
  await landed.getByRole("link").click({ timeout: 120_000 });
  await expect(page).toHaveURL(new RegExp(`/bots/${otherId}\\?topic=`));
  const copy = page.locator('[data-role="user"]').first();
  await expect(copy).toContainText(`Please check ${tag}`, { timeout: 120_000 });
  await expect(copy).toContainText(words);

  await page.goto(`/bots/${botId}`);
  await menuOf(reply).click({ timeout: 60_000 });
  await page.locator('[data-action="take-one"]').click();
  const sheet = page.locator("dialog[open]");
  await expect(sheet.locator('textarea[name="task"]')).toHaveValue(new RegExp(words));
  await expect(sheet.locator("[data-give-source]")).toBeVisible();
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet.locator('[data-give-sent="card"]')).toBeVisible({ timeout: 60_000 });
  await sheet.getByRole("link").click();
  await page.locator("[data-card-source]").getByRole("link").click({ timeout: 60_000 });
  await expect(page).toHaveURL(new RegExp(`/bots/${botId}`));
  await expect(reply).toBeInViewport({ timeout: 60_000 });
});

test("Escape ends the choosing and leaves the chat as it was", async ({ page }) => {
  await page.goto(`/bots/${botId}`);
  const words = `Check the lights ${tag}`;
  await page.locator("#composer").fill(words, { timeout: 60_000 });
  await page.keyboard.press("Enter");
  const reply = page.locator("article[data-entry]", { hasText: words }).last();
  await reply.locator("[data-message-menu]").click({ timeout: 120_000 });
  await page.locator('[data-action="take-select"]').click();
  await expect(page.locator("[data-take-bar]")).toBeVisible();
  // The menu takes the key for itself until it is gone.
  await expect(page.getByRole("menu")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-take-bar]")).toHaveCount(0);
  await expect(page.locator("[data-take]")).toHaveCount(0);
});
