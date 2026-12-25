import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { settleChat } from "../../src/chat.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The small things around a reply in bora's chats of the development Hermes: the next message the
// fake model suggests after a reply (scripts/dev/fake-model.mjs).

const composer = (page: Page) => page.locator("#composer");

test("a finished reply suggests the next message, which Tab puts in the box and never sends", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  try {
    await page.goto("/settings/profile");
    const on = page.locator("#settings-suggest-next").getByRole("switch");
    await expect(on).toHaveAttribute("aria-checked", "false", { timeout: 30_000 });
    await on.click();
    await expect(on).toHaveAttribute("aria-checked", "true");

    await settleChat(page, fixtures.bora);
    await composer(page).fill("Write the summary");
    await composer(page).press("Enter");
    const use = page.locator('[data-action="use-suggestion"]');
    await expect(use).toBeVisible({ timeout: 90_000 });
    const said = await page.locator('[data-role="user"]').count();
    await composer(page).focus();
    await page.keyboard.press("Tab");
    await expect(composer(page)).toHaveText("Now send it to the team");
    await expect(use).toHaveCount(0);
    expect(await page.locator('[data-role="user"]').count()).toBe(said);
    await composer(page).fill("");
  } finally {
    await rpc(stack, "settings/setAppearance", { suggestNext: false }, cookies);
  }
});
