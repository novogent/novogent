import type { Page } from "@playwright/test";

import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import { expect, test } from "../../src/test.ts";

// The desktop app's update offer: while an update waits, a blue download button stands on the rail
// before the Spend ring (on the phone home's bar in a narrow window) and opens a sheet whose
// "Update now" installs it; Settings shows the version with "Check now". The window is a browser
// page with a stand-in for the desktop preload that reports a fixed update status and records the
// install and the check; apps/desktop owns the update itself. Elements are found by data
// attributes, so the spec holds in both languages.

const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

interface Status {
  version: string;
  supported: boolean;
  phase: "idle" | "checking" | "downloading" | "ready" | "failed";
  next: string | null;
  percent: number | null;
  checkedAt: number | null;
  installed: boolean;
  local: { from: string; to: string } | null;
}

const IDLE: Status = {
  version: "0.0.1",
  supported: true,
  phase: "idle",
  next: null,
  percent: null,
  checkedAt: Date.now(),
  installed: true,
  local: null,
};
const READY: Status = { ...IDLE, phase: "ready", next: "9.9.9", percent: 100 };

/**
 * Gives the page every member the desktop preload exposes to a signed-in frame; `onUpdate` reports
 * `status`, and `installUpdate` and `checkForUpdates` are counted on the window.
 */
async function asDesktop(page: Page, status: Status): Promise<void> {
  await page.addInitScript((update) => {
    const calls = { install: 0, check: 0 };
    Object.defineProperty(window, "novogentUpdateCalls", { value: calls });
    const none = () => () => {};
    Object.defineProperty(window, "novogentDesktop", {
      value: Object.freeze({
        platform: "linux",
        version: update.version,
        setAttention() {},
        notify() {},
        setLanguage() {},
        setTheme() {},
        openInBrowser() {},
        openFile: async () => ({ ok: false, problem: "cancelled" }),
        showMenu() {},
        switchCompany() {},
        openCompanyWindow() {},
        addCompany() {},
        openAtLogin: async () => "off",
        setOpenAtLogin: async (on: boolean) => (on ? "on" : "off"),
        setCompanyLook() {},
        onCompanies(listener: (companies: unknown[]) => void) {
          listener([
            {
              id: "here",
              label: location.host,
              hue: null,
              colour: null,
              logo: null,
              waiting: 0,
              current: true,
            },
          ]);
          return () => {};
        },
        onUpdate(listener: (next: unknown) => void) {
          listener(update);
          return () => {};
        },
        checkForUpdates: async () => {
          calls.check += 1;
        },
        installUpdate: async () => {
          calls.install += 1;
          return true;
        },
        onOpen: none,
        onWake: none,
        onAnswer: none,
      }),
    });
  }, status);
}

const calls = (page: Page, which: "install" | "check") =>
  page.evaluate((key) => {
    const counted: unknown = Reflect.get(window, "novogentUpdateCalls");
    return typeof counted === "object" && counted !== null ? Reflect.get(counted, key) : null;
  }, which);

const rail = (page: Page) => page.locator("nav[data-rail]");
const spendRing = (page: Page) => rail(page).locator('a[data-rail-link="/company/budget"]');
const headerButton = (page: Page) => page.locator("header [data-update-open]");
const sheet = (page: Page) => page.locator("dialog[open] [data-update-sheet]");

test("an update that waits stands before the Spend ring and installs from its sheet", async ({
  page,
  capture,
}) => {
  await asDesktop(page, READY);
  await page.setViewportSize(WIDE);
  await page.goto("/");
  const button = rail(page).locator("[data-update-open]");
  await expect(button).toBeVisible({ timeout: 60_000 });
  await expect(spendRing(page)).toBeVisible({ timeout: 30_000 });
  await expect(button, "named with the version it installs").toHaveAttribute(
    "aria-label",
    /9\.9\.9/,
  );
  const before = await rail(page).evaluate((nav) => {
    const update = nav.querySelector("[data-update-open]");
    const spend = nav.querySelector('a[data-rail-link="/company/budget"]');
    return update && spend
      ? Boolean(update.compareDocumentPosition(spend) & Node.DOCUMENT_POSITION_FOLLOWING)
      : null;
  });
  expect(before, "the update button comes before the Spend ring").toBe(true);

  // Keyboard only: the button opens the sheet, which names the version and lives outside the rail.
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(sheet(page)).toHaveAttribute("data-update-sheet", "9.9.9");
  await expect(page.getByRole("dialog")).toContainText("9.9.9");
  await expect(rail(page).locator("dialog"), "the sheet keeps the page's palette").toHaveCount(0);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }

  const install = page.locator("dialog[open] [data-update-install]");
  await install.click();
  await expect.poll(() => calls(page, "install")).toBe(1);
  await expect(install, "it waits while the app restarts").toHaveAttribute("aria-busy", "true");

  await capture("desktop-update-phone", async (each) => {
    await asDesktop(each, READY);
    await each.goto("/");
    await expect(headerButton(each)).toBeVisible({ timeout: 60_000 });
  });
  await capture("desktop-update-sheet", async (each) => {
    await asDesktop(each, READY);
    await each.goto("/");
    await headerButton(each).click({ timeout: 60_000 });
    await expect(sheet(each)).toBeVisible();
  });
});

test("with nothing offered no update button shows, and Settings checks the channel", async ({
  page,
}) => {
  await asDesktop(page, IDLE);
  await page.setViewportSize(WIDE);
  await page.goto("/");
  await expect(spendRing(page)).toBeVisible({ timeout: 60_000 });
  await expect(rail(page).locator("[data-update-open]")).toHaveCount(0);

  await page.setViewportSize(PHONE);
  await expect(page.locator("header [data-menu-open]")).toBeVisible();
  await expect(headerButton(page)).toHaveCount(0);

  await page.goto("/settings/about");
  const row = page.locator("#desktop-updates");
  await expect(row).toBeVisible({ timeout: 30_000 });
  await expect(row.locator("[data-update-phase]")).toHaveAttribute("data-update-phase", "idle");
  await row.locator("[data-update-check]").click();
  await expect.poll(() => calls(page, "check")).toBe(1);
});
