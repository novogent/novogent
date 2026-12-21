import type { Page } from "@playwright/test";

import { Refused, rpc } from "../../src/account.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The root home is shared. Only the company that placed the stop may lift it.

test.describe.configure({ mode: "serial", timeout: 240_000 });

const acknowledged = { total: 1, confirmed: 1, pending: 0, failed: 0, independent: 0 };

const notice = (page: Page) => page.locator("[data-paused]");
const pauseAll = (page: Page) => page.locator('[data-action="pause-all"]');

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "budget/resumeAll", undefined, cookies);
});

test("Pause all holds every Bot until someone resumes, shown on the Budget page, the menu and a chat", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/company/budget");
  await expect(pauseAll(page)).toBeVisible({ timeout: 60_000 });
  await expect(notice(page)).toHaveCount(0);

  // Keyboard only: the bar's pause disc, then Enter.
  await pauseAll(page).focus();
  await page.keyboard.press("Enter");
  await expect(notice(page)).toBeVisible({ timeout: 30_000 });
  await expect(pauseAll(page)).toHaveCount(0);
  const state = await rpc(stack, "budget/state", undefined, cookies);
  expect(isRecord(state) && isRecord(state.paused) ? state.paused.by : null).toMatchObject({
    kind: "person",
  });
  expect(isRecord(state) ? state.pauseDelivery : null).toEqual(acknowledged);

  // The server refuses a message to any Bot while the company is paused.
  const refused = await rpc(
    stack,
    "bots/send",
    { botId: fixtures.ada, text: "hello" },
    cookies,
  ).then(
    () => null,
    (error: unknown) => error,
  );
  expect(refused).toBeInstanceOf(Refused);
  expect(refused instanceof Refused ? [refused.status, refused.code] : null).toEqual([
    409,
    "PAUSED",
  ]);

  await capture("budget-paused", async (each) => {
    await each.goto("/company/budget");
    await expect(notice(each)).toBeVisible({ timeout: 60_000 });
  });

  // The menu's rail marks the pause over the spend and opens the Budget page.
  await page.goto("/company");
  await page.locator("header [data-menu-open]").click();
  const paused = page.locator('dialog[open] [data-rail-link="paused"]');
  await expect(paused).toBeVisible();
  await paused.click();
  await expect(page).toHaveURL(/\/company\/budget$/);

  // A Bot's chat says why nothing starts, and resumes from there.
  await page.goto(`/bots/${fixtures.ada}`);
  await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
  await expect(notice(page)).toBeVisible();
  await capture("chat-paused", async (each) => {
    await each.goto(`/bots/${fixtures.ada}`);
    await expect(notice(each)).toBeVisible({ timeout: 60_000 });
  });
  await notice(page).locator('[data-action="resume-all"]').click();
  await expect(notice(page)).toHaveCount(0, { timeout: 30_000 });
  const after = await rpc(stack, "budget/state", undefined, cookies);
  expect(isRecord(after) ? after.paused : undefined).toBeNull();
  expect(isRecord(after) ? after.pauseDelivery : null).toEqual(acknowledged);

  await page.goto("/company/budget");
  await expect(pauseAll(page)).toBeVisible({ timeout: 60_000 });
});
