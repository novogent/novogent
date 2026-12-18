import type { Page } from "@playwright/test";

import { rpc, type StateCookie } from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// "What's new" after an update: a person whose last read notes are older than the running
// version sees the sheet once, on any page; a note opens its page, and after that the sheet stays
// closed. The About page opens the running version's notes again. The run's owner reads the notes
// up to the running version on a first visit, so the test sets an older one through the API.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const sheet = (page: Page) => page.locator("dialog[open]:has([data-whats-new])");

/** The running version and the one the owner last read, as the API answers. */
async function readNotes(stack: StackUrls, cookies: readonly StateCookie[]) {
  const value = await rpc(stack, "settings/whatsNew", undefined, cookies);
  if (typeof value !== "object" || value === null) throw new Error("settings/whatsNew: no object");
  const current = "current" in value ? value.current : null;
  const seen = "seen" in value ? value.seen : null;
  if (typeof current !== "string") throw new Error("settings/whatsNew: no current version");
  return { current, seen: typeof seen === "string" ? seen : null };
}

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  const { current } = await readNotes(stack, cookies);
  await rpc(stack, "settings/markWhatsNew", { version: current }, cookies);
});

test("after an update the notes open once, and a note opens its page", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  await page.goto("/company");
  await expect(page.locator("section#hub-going")).toBeVisible({ timeout: 60_000 });
  await expect
    .poll(async () => (await readNotes(stack, cookies)).seen, {
      message: "a first visit reads the running version without a sheet",
    })
    .not.toBeNull();
  await expect(sheet(page)).toHaveCount(0);

  await rpc(stack, "settings/markWhatsNew", { version: "0.0.0" }, cookies);
  await page.reload();
  await expect(sheet(page)).toBeVisible({ timeout: 60_000 });
  await expect(sheet(page).locator("[data-note]").first()).toBeVisible();
  await capture("whats-new", async (each) => {
    await rpc(stack, "settings/markWhatsNew", { version: "0.0.0" }, cookies);
    await each.goto("/company");
    await expect(sheet(each)).toBeVisible({ timeout: 60_000 });
  });

  await rpc(stack, "settings/markWhatsNew", { version: "0.0.0" }, cookies);
  await page.reload();
  await sheet(page).locator('[data-note="usage-history"] a').click();
  await expect(page).toHaveURL(/\/company\/usage$/);
  await expect(sheet(page)).toHaveCount(0);
  await page.reload();
  await expect(page.locator("[data-usage]")).toBeVisible({ timeout: 60_000 });
  await expect(sheet(page), "the notes open once").toHaveCount(0);

  await page.goto("/settings/about");
  await page.locator("#about-whats-new").click();
  await expect(sheet(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator("#about-whats-new")).toBeFocused();
});
