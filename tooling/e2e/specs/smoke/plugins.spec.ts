import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

// An owner looks after the plugins installed into ada. The development Hermes's own plugins stay:
// the spec switches automatic updates off and back, and reaches the removal question without a yes.

const fixtures = useDevelopmentBots();

test.describe.configure({ timeout: 600_000 });

test("an owner turns automatic plugin updates off and back, and is asked before a plugin goes", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const input = { botId: fixtures.ada };
  const auto = async () => {
    const updates = await rpc(stack, "abilities/pluginUpdates", input, cookies);
    return (updates as { auto: boolean }).auto;
  };
  const open = async (each: Page) => {
    await each.goto(`/bots/${fixtures.ada}/abilities`);
    await expect(each.locator("#plugins-auto")).toBeVisible({ timeout: 120_000 });
  };
  const before = await auto();
  try {
    await open(page);
    await capture("plugins", open);
    // Novogent's own plugins are what a Bot works through here, so the list leaves them out.
    await expect(page.locator('[data-plugin^="novogent"]')).toHaveCount(0);
    await page.locator("#plugins-auto").press("Space");
    await expect.poll(auto, { timeout: 30_000 }).toBe(!before);

    const asked = async (each: Page) => {
      await open(each);
      await each.locator("[data-action=plugin-options]").first().click();
      await each.locator("[data-action=remove-plugin]").click({ timeout: 30_000 });
      await expect(each.locator("[data-action=confirm-remove-plugin]")).toBeVisible();
    };
    await asked(page);
    await capture("plugin-remove", asked);
  } finally {
    await rpc(stack, "abilities/setPluginAutoUpdate", { ...input, on: before }, cookies);
  }
});
