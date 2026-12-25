import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The usage history (the Budget module) on the development Hermes with the fake model, which
// reports tokens for every call: a turn of ada's is counted under the last 7 days, per service,
// model and Bot, and the period switches between 7, 30 and 90 days in the address, by pointer and
// keyboard. The page also names the work the turn was for and opens it. Elements are found by id and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const bars = (page: Page) => page.locator("[data-usage-chart] > span");

test("the usage history counts a Bot's turn and switches its period in the address", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  await rpc(
    stack,
    "bots/send",
    { botId: fixtures.ada, text: "Count this turn.", how: "queue" },
    cookies,
  );
  await expect
    .poll(
      async () => {
        const usage = await rpc(stack, "budget/usage", { days: 7 }, cookies);
        return JSON.stringify(usage).includes(`"botId":"${fixtures.ada}"`);
      },
      { timeout: 120_000, message: "Hermes counts ada's turn" },
    )
    .toBe(true);

  await page.goto("/company/budget");
  await page.locator("a#budget-usage").click();
  await expect(page).toHaveURL(/\/company\/usage$/);
  await expect(page.locator('[data-usage="30"]')).toBeVisible({ timeout: 60_000 });
  await expect(bars(page)).toHaveCount(30);

  const period = (days: number) => page.locator(`main fieldset input[value="${days}"]`);
  await page
    .locator("main fieldset label")
    .filter({ has: page.locator('input[value="7"]') })
    .click();
  await expect(page).toHaveURL(/\/company\/usage\?days=7$/);
  await expect(page.locator('[data-usage="7"]')).toBeVisible({ timeout: 60_000 });
  await expect(period(7)).toBeChecked();
  await expect(bars(page)).toHaveCount(7);
  await expect(page.locator(`[id="usage-bot-${fixtures.ada}"]`)).toBeVisible();
  await expect(page.locator('[id^="usage-service-"]').first()).toBeVisible();
  // The same period by the work it was for: every part and the total are one sum.
  const work = (await rpc(stack, "budget/workUsage", { days: 7 }, cookies, 60_000)) as {
    total: { calls: number };
    byKind: { kind: string; calls: number }[];
  };
  expect(work.byKind.find((line) => line.kind === "chats")?.calls).toBeGreaterThan(0);
  expect(work.byKind.reduce((sum, line) => sum + line.calls, 0)).toBeGreaterThanOrEqual(
    work.total.calls,
  );
  await expect(page.locator("#usage-kind-chats")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[id^="usage-work-"]').first()).toBeVisible();
  await capture("usage-week", async (each) => {
    await each.goto("/company/usage?days=7");
    await expect(each.locator(`[id="usage-bot-${fixtures.ada}"]`)).toBeVisible({ timeout: 60_000 });
  });

  await period(7).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('[data-usage="90"]')).toBeVisible({ timeout: 60_000 });
  await expect(bars(page)).toHaveCount(90);

  // A piece of work opens what it was.
  await page.locator(`a[id^="usage-work-"][href^="/bots/${fixtures.ada}"]`).first().click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}`));
});
