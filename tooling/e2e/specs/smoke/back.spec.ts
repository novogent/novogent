import type { Page } from "@playwright/test";

import { expect, test } from "../../src/test.ts";

// Every page's Back as the run's owner on a phone: it returns to the page the person came from,
// wherever that was, and on a page the tab opened first it goes to the page above, in place of
// it, so that page's Back leads further up. The policy page links to the change log, whose page
// sits under About in Settings. Elements are found by id, href and data attribute, never by translated text.
// The router keeps the last page up until the next one has loaded, so each step waits for the new
// page's own content before it presses Back.

const back = (page: Page) => page.locator("[data-back]");
const at = (path: string) => (url: URL) => url.pathname === path;
const changeLog = (page: Page) => page.locator('main :is(#changes-empty, [id^="change-"])').first();
const about = (page: Page) => page.locator('main a[href="/settings/changes"]');
const settings = (page: Page) => page.locator('main a[href="/settings/about"]');

test("Back returns to the page the person came from, and a page opened first goes up", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/company/policy");
  // A phone's policy page links to the change log from its bar.
  const changes = page.locator('header a[href="/settings/changes"]');
  await expect(changes).toBeVisible({ timeout: 60_000 });
  await changes.click();
  await expect(changeLog(page)).toBeVisible({ timeout: 60_000 });
  // The drawn Back is a disc with a chevron; its name is what a screen reader says.
  await expect(back(page), "Back is named, not only drawn").toHaveAccessibleName(/\S/);
  await back(page).focus();
  await page.keyboard.press("Enter");
  await expect(page, "Back returns to the policy, not to Settings").toHaveURL(
    at("/company/policy"),
  );

  await page.goto("/settings/changes");
  await expect(changeLog(page)).toBeVisible({ timeout: 60_000 });
  await back(page).click();
  await expect(page, "a page opened first goes up to its section").toHaveURL(at("/settings/about"));
  await expect(about(page)).toBeVisible({ timeout: 60_000 });
  await back(page).click();
  await expect(page, "the section took its place, so its Back goes further up").toHaveURL(
    at("/settings"),
  );
  await expect(settings(page)).toBeVisible({ timeout: 60_000 });
  await back(page).click();
  await expect(page, "Settings took the section's place in turn").toHaveURL(at("/"));

  await capture("settings-changes-back", async (each) => {
    await each.goto("/settings/changes");
    await expect(changeLog(each)).toBeVisible({ timeout: 60_000 });
  });
});
