import type { Page } from "@playwright/test";

import { expect, test, useDevelopmentBots } from "../../src/test.ts";

// The policy page links to the change log, which sits under About in Settings.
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

test.describe("Bot chat on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const bots = useDevelopmentBots();

  test("one tap on Back reaches the roster and its menu after switching Bots", async ({
    page,
    capture,
  }) => {
    await page.goto(`/bots/${bots.ada}`);
    await expect(back(page)).toBeVisible({ timeout: 60_000 });
    await back(page).press("Enter");
    await expect(page).toHaveURL(at("/"));

    await page.locator(`main [data-roster-link="${bots.ada}"]`).tap();
    await expect(back(page)).toBeVisible();
    await page.keyboard.press("Control+k");
    const palette = page.locator("dialog[data-palette-layer][open]");
    await expect(palette.getByRole("combobox")).toBeFocused();
    await palette.getByRole("combobox").fill(bots.nameOf(bots.bora));
    await palette.locator(`[data-palette-option="chat:${bots.bora}"]`).tap();
    await expect(page.locator(`header a[href="/bots/${bots.bora}/about"]`)).toBeVisible();

    await back(page).tap();
    await expect(page).toHaveURL(at("/"));
    await expect(page.locator(`main [data-roster-link="${bots.bora}"]`)).toBeVisible();
    await page.locator("header [data-menu-open]").tap();
    await expect(page.locator("dialog[open] [data-rail]")).toBeVisible();

    await capture("bot-chat-back", async (each) => {
      await each.goto(`/bots/${bots.bora}`);
      await expect(each.locator("#composer")).toBeVisible({ timeout: 60_000 });
    });
  });
});
