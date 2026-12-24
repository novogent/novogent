import type { Page } from "@playwright/test";

import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import { expect, test } from "../../src/test.ts";

// The desktop app's workspaces at the head of the account panel: their order, which the person
// changes, the ones that wait, and the search and filter of a long list. The window is a browser
// page with a stand-in for the desktop preload that keeps the list and records what is asked of
// it; specs/desktop covers the app itself.

interface Workspace {
  id: string;
  label: string;
  hue: number;
  colour: null;
  logo: null;
  waiting: number;
  current: boolean;
}

const NAMES = [
  "Atölye Kahve",
  "Kuzey Ajans",
  "Ev",
  "Işık Mimarlık",
  "Deniz Turizm",
  "Çınar Okulu",
  "Bulut Yazılım",
  "Güneş Enerji",
  "Liman Lojistik",
  "Orman Yayınları",
  "Pınar Kliniği",
  "Zeytin Çiftliği",
];

/** The first `count` workspaces, with this page's own at place `current` and Bots waiting in two. */
const workspaces = (count: number, current: number): Workspace[] =>
  NAMES.slice(0, count).map((label, index) => ({
    id: `w${index}`,
    label,
    hue: [90, 255, 40][index % 3] ?? 90,
    colour: null,
    logo: null,
    waiting: index === 1 ? 2 : index === 2 ? 1 : 0,
    current: index === current,
  }));

async function asDesktop(page: Page, list: Workspace[]): Promise<void> {
  await page.addInitScript((start) => {
    let companies = start;
    const asked: string[] = [];
    const listeners = new Set<(companies: unknown[]) => void>();
    const none = () => () => {};
    Object.defineProperty(window, "novogentAsked", { value: asked });
    Object.defineProperty(window, "novogentDesktop", {
      value: Object.freeze({
        platform: "linux",
        version: "0.0.1",
        setAttention() {},
        notify() {},
        setLanguage() {},
        setTheme() {},
        setCompanyLook() {},
        openAtLogin: async () => "off",
        switchCompany: (id: string) => asked.push(`switch ${id}`),
        openCompanyWindow: (id: string) => asked.push(`window ${id}`),
        addCompany: () => asked.push("add"),
        moveCompany(id: string, to: number) {
          asked.push(`move ${id} ${to}`);
          const next = companies.filter((company) => company.id !== id);
          next.splice(to, 0, ...companies.filter((company) => company.id === id));
          companies = next;
          for (const each of listeners) each(companies);
        },
        onCompanies(listener: (companies: unknown[]) => void) {
          listeners.add(listener);
          listener(companies);
          return () => listeners.delete(listener);
        },
        onUpdate: none,
        onOpen: none,
        onWake: none,
        onAnswer: none,
      }),
    });
  }, list);
}

const asked = (page: Page) =>
  page.evaluate(() => [...(Reflect.get(window, "novogentAsked") as string[])]);
const panel = (page: Page) => page.locator("[data-account-card]");
const rows = (page: Page) => panel(page).locator("button[data-company]");
const names = (page: Page) =>
  rows(page).evaluateAll((all) => all.map((row) => row.getAttribute("data-company")));

async function openPanel(page: Page): Promise<void> {
  await page.goto("/");
  const button = page.locator('[data-menu="company-switcher"]').filter({ visible: true });
  const menu = page.locator("header [data-menu-open]").filter({ visible: true });
  await expect(button.or(menu).first()).toBeVisible({ timeout: 60_000 });
  if (!(await button.isVisible())) await menu.click();
  await button.click();
  await expect(panel(page)).toBeVisible();
}

test("the workspaces keep the person's order under their button, and an arrow or a drag changes it", async ({
  page,
  capture,
}) => {
  await asDesktop(page, workspaces(3, 1));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPanel(page);

  const button = page.locator('[data-rail] [data-menu="company-switcher"]');
  const popup = page.locator('[data-slot="popover-content"]');
  await expect
    .poll(async () => {
      const [over, under] = await Promise.all([button.boundingBox(), popup.boundingBox()]);
      return over && under && under.y >= over.y + over.height && Math.abs(under.x - over.x) < 1;
    }, "the panel hangs under its button")
    .toBe(true);
  expect(await names(page)).toEqual(["Atölye Kahve", "Kuzey Ajans", "Ev"]);
  await expect(rows(page).nth(1)).toHaveAttribute("aria-current", "true");
  await expect(panel(page).locator("[data-company-window]")).toHaveCount(2);
  await expect(panel(page).locator('input[type="search"]')).toHaveCount(0);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }

  // The keyboard moves a row a place at a time and stays on it.
  await panel(page).locator('[data-action="arrange-workspaces"]').click();
  const up = panel(page)
    .locator("li")
    .filter({ has: page.locator('[data-company="Ev"]') })
    .locator('[data-action="workspace-up"]');
  await up.press("Enter");
  await up.press("Enter");
  expect(await names(page)).toEqual(["Ev", "Atölye Kahve", "Kuzey Ajans"]);
  await expect(up).toBeFocused();
  await up.press("Enter");
  expect(await asked(page), "the first row goes no further").toEqual(["move w2 1", "move w2 0"]);
  await panel(page).locator('[data-action="arrange-workspaces"]').click();

  // A mouse drags the row itself, and letting go does not open that workspace.
  const from = await rows(page).nth(0).boundingBox();
  const to = await rows(page).nth(2).boundingBox();
  if (!from || !to) throw new Error("A workspace row has no box.");
  await page.mouse.move(from.x + 80, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 80, from.y + from.height, { steps: 5 });
  await page.mouse.move(to.x + 80, to.y + to.height / 2 + 4, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => names(page)).toEqual(["Atölye Kahve", "Kuzey Ajans", "Ev"]);
  expect(await asked(page)).toEqual(["move w2 1", "move w2 0", "move w2 2"]);

  await rows(page).nth(0).click();
  await expect(panel(page)).toHaveCount(0);
  expect((await asked(page)).at(-1)).toBe("switch w0");

  await capture("desktop-workspaces", async (each) => {
    await asDesktop(each, workspaces(3, 1));
    await openPanel(each);
  });
});

test("the app's sign-in offers its other workspaces and another one", async ({
  browser,
  stack,
}) => {
  const context = await browser.newContext({
    baseURL: stack.web,
    serviceWorkers: "block",
    // Else it takes over the run's signed-in session.
    storageState: { cookies: [], origins: [] },
  });
  const page = await context.newPage();
  try {
    await asDesktop(page, workspaces(3, 1));
    await page.goto("/login");
    await expect(page.locator('main [aria-current="true"]')).toHaveText("Kuzey Ajans", {
      timeout: 30_000,
    });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
    await page.locator("#workspace-w2").click();
    await page.locator("#add-workspace").click();
    expect(await asked(page)).toEqual(["switch w2", "add"]);
  } finally {
    await context.close();
  }
});

test("a long list opens at the current workspace and narrows by name or by what waits", async ({
  page,
  capture,
}) => {
  await asDesktop(page, workspaces(12, 10));
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPanel(page);

  const search = panel(page).locator('input[type="search"]');
  await expect(search).toBeFocused();
  await expect(rows(page)).toHaveCount(12);
  await expect(rows(page).nth(10), "the current one is in view").toBeInViewport({ ratio: 1 });
  await expect(rows(page).nth(0)).not.toBeInViewport();
  await expect(panel(page).locator('[data-action="sign-out"]')).toBeInViewport({ ratio: 1 });
  const found = await scanAccessibility(page);
  expect(found, describeViolations(found)).toEqual([]);

  await panel(page).locator('[data-filter="waiting"]').click();
  expect(await names(page)).toEqual(["Kuzey Ajans", "Ev"]);
  await panel(page).locator('[data-filter="all"]').click();

  await search.fill("nobody");
  await expect(rows(page)).toHaveCount(0);
  await search.press("Escape");
  await expect(panel(page), "the first Escape clears the search").toBeVisible();
  await expect(rows(page)).toHaveCount(12);

  // Case and accents do not count, and Enter opens the match.
  await search.fill("cinar");
  expect(await names(page)).toEqual(["Çınar Okulu"]);
  await search.press("Enter");
  await expect(panel(page)).toHaveCount(0);
  expect(await asked(page)).toEqual(["switch w5"]);

  await capture("desktop-workspaces-many", async (each) => {
    await asDesktop(each, workspaces(12, 10));
    await openPanel(each);
  });
});
