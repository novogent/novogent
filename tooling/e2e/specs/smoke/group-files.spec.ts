import type { Page } from "@playwright/test";

import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// A group's files and its Bots on the development Hermes: a Bot is taken out and brought back with
// Undo, a file and a picture go with a message and open again, and a Bot cannot join right after.

const tag = Date.now().toString(36);
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const log = (page: Page) => page.getByRole("log");
const box = (page: Page, bot: string) => page.locator(`input[data-member="${bot}"]`);
const row = (page: Page, bot: string) => page.locator("label", { has: box(page, bot) });

let groupId = "";

test.describe.configure({ mode: "serial" });

async function editBots(page: Page) {
  await page.locator("#group-title").click();
  await page.locator("#group-change-bots").click();
  await expect(page.locator("#group-bots")).toBeVisible();
}

test("a group's Bots change from its sheet, and Undo brings back the one taken out", async ({
  page,
  capture,
}) => {
  await page.goto("/groups/new");
  for (const bot of [fixtures.ada, fixtures.bora, fixtures.main])
    await row(page, bot).click({ timeout: 60_000 });
  await page.locator("#group-name").fill(`Files ${tag}`);
  await page.locator('button[type="submit"]').last().click();
  await expect(page).toHaveURL(/\/groups\/g-[a-z0-9]+$/, { timeout: 60_000 });
  groupId = new URL(page.url()).pathname.split("/").pop() ?? "";
  await expect(page.locator("#group-composer")).toBeVisible({ timeout: 60_000 });

  await editBots(page);
  await row(page, fixtures.main).click();
  await expect(box(page, fixtures.main)).not.toBeChecked();
  await page.locator("#group-bots-save").click();
  // The sheet closes, so the Undo behind it can be pressed.
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 30_000 });
  await expect(log(page).locator('[data-note="members"]')).toHaveCount(1, { timeout: 30_000 });
  await page.locator("[data-sonner-toast] button[data-action]").first().click();
  await expect(log(page).locator('[data-note="members"]')).toHaveCount(2, { timeout: 30_000 });
  await page.locator("#group-title").click();
  await expect(page.getByRole("dialog").locator(`a[href="/bots/${fixtures.main}"]`)).toHaveCount(1);
  await page.keyboard.press("Escape");

  await capture("group-bots", async (each) => {
    await each.goto(`/groups/${groupId}`);
    await expect(each.locator("#group-composer")).toBeVisible({ timeout: 60_000 });
    await editBots(each);
  });
});

test("files go with a message and open again; a new Bot waits until they are further back", async ({
  page,
  capture,
}) => {
  await page.goto(`/groups/${groupId}`);
  await expect(page.locator("#group-composer")).toBeVisible({ timeout: 60_000 });
  await editBots(page);
  await row(page, fixtures.main).click();
  await page.locator("#group-bots-save").click();
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 30_000 });

  await page.locator('form:has(#group-composer) input[type="file"]').setInputFiles([
    { name: `plan-${tag}.txt`, mimeType: "text/plain", buffer: Buffer.from("Milk and bread\n") },
    { name: `dot-${tag}.png`, mimeType: "image/png", buffer: PIXEL },
  ]);
  await expect(page.locator("[data-picked]")).toHaveCount(2);
  await page.locator("#group-composer").fill("Here is the list");
  await page.locator("#group-send").click();
  await expect(page.locator("[data-picked]")).toHaveCount(0);

  const sent = log(page).locator(`[data-sent-file="plan-${tag}.txt"]`);
  await expect(sent).toBeVisible({ timeout: 60_000 });
  await expect(log(page).locator(`[data-picture="dot-${tag}.png"]`)).toBeVisible({
    timeout: 30_000,
  });
  await sent.click();
  await expect(page.getByRole("dialog")).toContainText("Milk and bread", { timeout: 30_000 });
  await page.keyboard.press("Escape");
  await expect(page.locator("#group-send")).toBeVisible({ timeout: 120_000 });

  await capture("group-files", async (each) => {
    await each.goto(`/groups/${groupId}`);
    await expect(log(each).locator(`[data-sent-file="plan-${tag}.txt"]`)).toBeVisible({
      timeout: 60_000,
    });
  });

  await editBots(page);
  await row(page, fixtures.main).click();
  await page.locator("#group-bots-save").click();
  await expect(page.locator("#group-bots [role=alert]")).toBeVisible({
    timeout: 30_000,
  });
  await page.locator("#group-bots").getByRole("button").first().click();
});
