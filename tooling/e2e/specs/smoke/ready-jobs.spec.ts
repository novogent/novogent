import type { Page } from "@playwright/test";

import { busy } from "../../src/controls.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The ready jobs of the Routines page (/routines?view=ready) and the page about how a person writes
// (/settings/profile). The development Hermes has no mail account, so the mail jobs say what they
// need, and meeting notes, which need no account, go all the way into a chat.

const row = (page: Page, job: string) => page.locator(`[data-job="${job}"]`);
const sheet = (page: Page) => page.locator("dialog[open]");

async function openJobs(page: Page): Promise<void> {
  await page.goto("/routines?view=ready");
  await expect(row(page, "after-meeting")).toBeVisible({ timeout: 60_000 });
  await expect(busy(page)).toHaveCount(0, { timeout: 60_000 });
}

test("a mail job names the account it lacks, and meeting notes open a chat", async ({
  page,
  capture,
}) => {
  await openJobs(page);
  await expect(page.locator("[data-job]")).toHaveCount(7);
  await expect(row(page, "mail-sort")).not.toHaveAttribute("data-state", "ready");
  await expect(row(page, "mail-sort").locator('[data-action="choose-job"]')).toHaveCount(0);
  await capture("ready-jobs", openJobs);

  await row(page, "after-meeting").locator('[data-action="choose-job"]').press("Enter");
  const notes = sheet(page).locator('[name="meeting-notes"]');
  await expect(notes).toBeVisible();
  const submit = sheet(page).locator('button[type="submit"]');
  await expect(submit).toBeDisabled();
  await notes.fill("Smoke meeting: Ana sends the price list by Friday.");
  const bora = sheet(page).locator(`[role="radio"][data-value="${fixtures.bora}"]`);
  if ((await bora.count()) > 0) await bora.click();
  await submit.click();
  await expect(page).toHaveURL(/\/bots\/[^/?]+\?.*topic=/, { timeout: 60_000 });
  await expect(page.getByText("Ana sends the price list by Friday.").first()).toBeVisible({
    timeout: 60_000,
  });
});

test("the page about how a person writes asks before anything is read", async ({
  page,
  capture,
}) => {
  const open = async (each: Page) => {
    await each.goto("/settings/profile");
    await each.locator("#settings-writing").click();
    await expect(sheet(each).locator('[data-action="allow-style"]')).toBeVisible({
      timeout: 60_000,
    });
  };
  await open(page);
  await expect(sheet(page).locator('[data-action="allow-style"]')).toBeDisabled({
    timeout: 60_000,
  });
  await expect(sheet(page).locator('[name="writing-style"]')).toHaveCount(0);
  await capture("writing-style", open);
});
