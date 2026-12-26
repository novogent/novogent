import { type Page } from "@playwright/test";

import { expect, test, useDevelopmentBots } from "../../src/test.ts";

// A read that fails: over a page that already shows its content, the content and a form half filled
// in stay and one notice says it, unless the server refuses the person. A page that lists several
// reads together never says that nothing waits while one of them is missing.

useDevelopmentBots();

test.describe.configure({ timeout: 180_000 });
test.use({ viewport: { width: 390, height: 844 } });

/** Reads what the page shows again, as coming back to the tab does. */
const comeBack = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event("visibilitychange")));

const notice = (page: Page) =>
  page.locator('[data-sonner-toast][data-type="error"]').filter({ has: page.locator("button") });

test("a refresh that fails leaves the page and the words being typed, and a refusal takes them away", async ({
  page,
}) => {
  const STYLE = /\/rpc\/style\/page/;
  await page.goto("/settings/writing");
  const words = page.locator("main textarea").first();
  await expect(words).toBeVisible({ timeout: 60_000 });
  await words.fill("Short sentences, no greetings.");

  await page.route(STYLE, (route) => route.abort());
  await comeBack(page);
  // The query is tried three more times, over about seven seconds, before it counts as failed.
  await expect(notice(page)).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator('main [role="alert"]')).toHaveCount(0);
  await expect(words).toHaveValue("Short sentences, no greetings.");

  await page.unroute(STYLE);
  const read = page.waitForResponse(STYLE);
  await notice(page).locator("button").last().click();
  expect((await read).ok(), "Try again reads the page again").toBe(true);
  await expect(words).toHaveValue("Short sentences, no greetings.");

  await page.route(STYLE, (route) =>
    route.fulfill({
      status: 403,
      contentType: "application/json",
      body: JSON.stringify({
        json: { defined: false, code: "FORBIDDEN", status: 403, message: "x" },
      }),
    }),
  );
  await comeBack(page);
  await expect(words).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator('main [role="alert"]')).toBeVisible();
});

test("For you and Ask colleagues say what they could not read, and Try again reads it", async ({
  page,
}) => {
  const forYou = page.locator("#for-you");
  for (const [address, call] of [
    ["/waiting", /\/rpc\/reminders\/list/],
    ["/waiting", /\/rpc\/mail\/notices/],
    ["/colleagues", /\/rpc\/colleagues\/received/],
  ] as const) {
    await page.route(call, (route) => route.abort());
    await page.goto(address);
    const failed = page.locator('main [role="alert"]');
    await expect(failed, `${address} without ${call.source}`).toHaveCount(1, { timeout: 60_000 });
    if (address === "/waiting") {
      await expect(forYou).toHaveAttribute("aria-busy", "false", { timeout: 60_000 });
      await expect(page.locator("#for-you-empty")).toHaveCount(0);
    }
    await page.unroute(call);
    await failed.locator("button").click();
    await expect(failed).toHaveCount(0, { timeout: 30_000 });
  }
});
