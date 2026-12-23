import type { Page, Route } from "@playwright/test";

import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import { expect, test } from "../../src/test.ts";

// Novogent's own updates in Settings, Server, on a phone. The isolated server is no installation,
// so the first test reads its real answer and the others answer the API here: no press here asks
// the release channel and nothing is installed. packages/installer and packages/api test the
// update itself. Elements are found by id and data attributes, never by translated text.

const PHONE = { width: 390, height: 844 };
const HOUR = 3_600_000;

const panel = (page: Page) => page.locator("#novogent-update");
const waiting = (page: Page) => page.locator("#novogent-update-waiting");

/** The state of an installation with a security update waiting; `extra` replaces its parts. */
const stateOf = (extra: Record<string, unknown> = {}) => ({
  setUp: true,
  way: "here",
  version: "0.0.7",
  automatic: true,
  checkedAt: Date.now() - HOUR,
  problem: null,
  quiet: null,
  waiting: {
    version: "0.0.8",
    urgency: "security",
    notes: { en: "Fixes a problem.", tr: "Bir sorunu giderir." },
    minHermes: "1.0.0",
    hold: null,
    from: Date.now() + HOUR,
    latest: Date.now() + 72 * HOUR,
    postponed: false,
    postponeTo: Date.now() + 25 * HOUR,
    canInstall: true,
  },
  running: null,
  last: null,
  ...extra,
});

const answer = (json: unknown) => (route: Route) =>
  route.fulfill({ contentType: "application/json", body: JSON.stringify({ json }) });

test.use({ viewport: PHONE });

test("a server that cannot install by itself offers the check and no switch", async ({ page }) => {
  await page.goto("/settings/server");
  await expect(panel(page)).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("#novogent-update-check")).toBeVisible();
  await expect(page.locator("#novogent-update-automatic")).toHaveCount(0);
});

test("the owner puts a security update off, switches it off and installs it", async ({ page }) => {
  let state = stateOf();
  await page.route(/\/rpc\/updates\/state/, (route) => answer(state)(route));
  await page.route(/\/rpc\/updates\/postpone/, async (route) => {
    state = stateOf({ waiting: { ...state.waiting, postponed: true, postponeTo: null } });
    await answer(state)(route);
  });
  await page.route(/\/rpc\/updates\/setAutomatic/, async (route) => {
    state = stateOf({
      automatic: false,
      waiting: { ...state.waiting, hold: "off", from: null, latest: null, postponeTo: null },
    });
    await answer(state)(route);
  });
  await page.route(/\/rpc\/updates\/install/, async (route) => {
    state = stateOf({ waiting: state.waiting, running: { version: "0.0.8", stage: "installing" } });
    await answer(state)(route);
  });

  await page.goto("/settings/server");
  await expect(waiting(page)).toHaveAttribute("data-hold", "none", { timeout: 60_000 });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }

  await page.locator("#novogent-update-postpone").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#novogent-update-postpone")).toHaveCount(0);

  const automatic = page.locator("#novogent-update-automatic");
  await automatic.click();
  await expect(automatic).toHaveAttribute("aria-checked", "false");
  await expect(waiting(page)).toHaveAttribute("data-hold", "off");

  await page.locator("#novogent-update-install").click();
  await expect(panel(page).getByRole("status")).toBeVisible();
  await expect(waiting(page)).toHaveCount(0);
});

test("a security update only a person can install stays on the owner's screens", async ({
  page,
}) => {
  const held = { ...stateOf().waiting, hold: "way", from: null, latest: null, postponeTo: null };
  let state = stateOf({ way: "container", waiting: { ...held, canInstall: false } });
  await page.route(/\/rpc\/updates\/state/, (route) => answer(state)(route));
  const notice = page.locator('[data-security-notice="container"]');
  for (const path of ["/", "/waiting"]) {
    await page.goto(path);
    await expect(notice).toBeVisible({ timeout: 60_000 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const found = await scanAccessibility(page);
      expect(found, describeViolations(found)).toEqual([]);
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/files");
  await page.locator("[data-security-update]").focus();
  await page.keyboard.press("Enter");
  await expect(waiting(page)).toHaveAttribute("data-hold", "way", { timeout: 60_000 });

  state = stateOf();
  await page.goto("/files");
  await expect(page.locator('a[href="/settings"]').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator("[data-security-update]")).toHaveCount(0);
});

test("a refused press says so and the page reads the state again", async ({ page }) => {
  await page.route(/\/rpc\/updates\/state/, answer(stateOf()));
  await page.route(/\/rpc\/updates\/install/, (route) =>
    route.fulfill({
      status: 409,
      contentType: "application/json",
      body: JSON.stringify({
        json: {
          defined: false,
          code: "CONFLICT",
          status: 409,
          message: "Another update is running.",
        },
      }),
    }),
  );
  await page.goto("/settings/server");
  await page.locator("#novogent-update-install").click({ timeout: 60_000 });
  await expect(page.locator("[data-sonner-toast]")).toBeVisible();
  await expect(waiting(page)).toBeVisible();
});
