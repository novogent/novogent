import type { Page } from "@playwright/test";

import { busy } from "../../src/controls.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The ready jobs of the Routines page (/routines?view=ready) and the page about how a person writes
// (/settings/writing). The development Hermes has no mail account, so the mail jobs say what they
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

test("a person's own words stay on their page, and without a mailbox of theirs nothing is read", async ({
  page,
  capture,
}) => {
  const open = async (each: Page) => {
    await each.goto("/settings/profile");
    await each.locator("#settings-writing").click();
    await expect(each).toHaveURL(/\/settings\/writing$/);
    await expect(each.locator("[data-no-mailbox]")).toBeVisible({ timeout: 60_000 });
  };
  await open(page);
  const words = page.locator('[name="writing-style"]');
  const save = page.locator('form:has([name="writing-style"]) button[type="submit"]');
  await expect(save).toBeDisabled();
  await words.fill("Greets with Hello and signs with the first name.");
  await save.click();
  await expect(save).toBeDisabled({ timeout: 60_000 });
  await page.reload();
  await expect(words).toHaveValue("Greets with Hello and signs with the first name.", {
    timeout: 60_000,
  });
  await expect(page.locator('[data-action="learn-start"]')).toHaveCount(0);
  await expect(page.locator('[data-action="forget-learned"]')).toHaveCount(0);
  await capture("writing-style", open);
});
