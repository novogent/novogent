import type { Browser, Page } from "@playwright/test";

import { createInvitationToken, newCredentials, signUp } from "../../src/account.ts";
import type { StateCookie } from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

// What the pages offer somebody who is no owner: nothing the server refuses, and in its place the
// files Bots handed over to them and words that say whom to ask.

const fixtures = useDevelopmentBots();

async function asPerson(
  browser: Browser,
  baseURL: string,
  cookies: readonly StateCookie[],
  visit: (page: Page) => Promise<void>,
): Promise<void> {
  const context = await browser.newContext({
    baseURL,
    serviceWorkers: "block",
    storageState: { cookies: [...cookies], origins: [] },
    viewport: { width: 390, height: 844 },
  });
  try {
    await visit(await context.newPage());
  } finally {
    await context.close();
  }
}

test("a member is offered no owner's action, and reads whom to ask", async ({
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, "Smoke plain member", [
    {
      botId: fixtures.ada,
      rights: { message: true, share: false, assign: false, manage: false },
    },
  ]);
  const member = await signUp(stack, newCredentials("Smoke plain member"), token);
  await asPerson(browser, stack.web, member, async (page) => {
    await page.goto("/files");
    await expect(page.getByRole("region", { name: /Handed over|Teslim edilenler/ })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.locator('main a[href="/files/handed-over"]')).toHaveCount(0);
    await expect(page.locator("[data-upload-input]")).toHaveCount(0);

    for (const path of ["/bots/new", "/bots/from-link"]) {
      await page.goto(path);
      await expect(page.locator('[data-not-given="make"]')).toBeVisible({ timeout: 60_000 });
    }
    await page.goto(`/bots/${fixtures.ada}/messaging`);
    await expect(page.locator('[data-not-given="manage"]')).toBeVisible({ timeout: 60_000 });

    await page.goto("/settings/transfer");
    await expect(page.getByText(/^Only an owner takes|^Ayarları ve Bot/)).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.locator("#export-settings, #import-settings")).toHaveCount(0);

    await page.goto(`/bots/${fixtures.ada}`);
    await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('[data-chat-bar-item="routines"]')).toHaveCount(0);
  });
});

test("a person no Bot is open to is not asked to pick one for a routine", async ({
  browser,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, "Smoke without Bots", []);
  const nobody = await signUp(stack, newCredentials("Smoke without Bots"), token);
  await asPerson(browser, stack.web, nobody, async (page) => {
    await page.goto("/routines");
    await expect(page.locator("main h2").first()).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('main a[href*="/routines?new"]')).toHaveCount(0);
  });
});
