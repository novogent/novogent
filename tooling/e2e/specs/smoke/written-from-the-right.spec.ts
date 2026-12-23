import type { Page } from "@playwright/test";

import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The layout of a language written from the right, set on the page by hand: it must hold before
// any such language has a catalog.

const turn = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });

const PHONE = { width: 390, height: 844 };

const spill = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
  });

for (const [locale, dir] of [
  ["ar", "rtl"],
  ["fa", "rtl"],
  ["de", "ltr"],
  ["el", "ltr"],
  ["bg", "ltr"],
] as const)
  test(`${locale} is taken from the browser and fits a phone`, async ({
    browser,
    owner,
    stack,
  }) => {
    const { cookies } = await owner.session();
    const context = await browser.newContext({
      baseURL: stack.web,
      locale,
      serviceWorkers: "block",
      viewport: PHONE,
      storageState: { cookies: [...cookies], origins: [] },
    });
    const page = await context.newPage();
    for (const path of ["/company", "/settings", "/board", "/routines", "/company/policy"]) {
      await page.goto(path);
      await expect(page.locator("main").first()).toBeVisible({ timeout: 60_000 });
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator("html")).toHaveAttribute("dir", dir);
      await expect.poll(() => spill(page), `${path} in ${locale}`).toBeLessThanOrEqual(0);
    }
    await page.goto("/settings");
    const theme = page.locator("main li:has(fieldset)").first();
    await expect(theme).toBeVisible({ timeout: 60_000 });
    const cut = await theme
      .locator(".truncate")
      .evaluateAll((all) => all.filter((each) => each.scrollWidth > each.clientWidth).length);
    expect(cut, `the theme's name in ${locale}`).toBe(0);
    await context.close();
  });

test("the frame and the pages mirror, and nothing leaves the window", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/bots/${fixtures.ada}`);
  const list = page.locator("aside#chat-list");
  await expect(list).toBeVisible({ timeout: 60_000 });
  await turn(page);
  const box = await list.boundingBox();
  expect(box?.x ?? 0, "the chat list stands on the right").toBeGreaterThan(640);

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of [
      `/bots/${fixtures.ada}`,
      "/settings",
      "/company/goals",
      "/company/organization",
      "/board",
      "/routines",
      "/files",
    ]) {
      await page.goto(path);
      const drawn = page.locator(path.startsWith("/bots/") ? "#composer" : "main").first();
      await expect(drawn).toBeVisible({ timeout: 60_000 });
      await turn(page);
      await expect.poll(() => spill(page), `${path} at ${width} px`).toBeLessThanOrEqual(0);
    }
  }
});
