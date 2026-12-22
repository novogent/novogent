import type { Page } from "@playwright/test";

import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The layout of a language written from the right, set on the page by hand: it must hold before
// any such language has a catalog.

const turn = (page: Page) =>
  page.evaluate(() => {
    document.documentElement.dir = "rtl";
  });

const spill = (page: Page) =>
  page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement;
    return scrollWidth - clientWidth;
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
      await expect(page.locator("main").first()).toBeVisible({ timeout: 60_000 });
      await turn(page);
      await expect.poll(() => spill(page), `${path} at ${width} px`).toBeLessThanOrEqual(0);
    }
  }
});
