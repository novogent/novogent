import type { Page } from "@playwright/test";

import { expect, test } from "../../src/test.ts";

async function open(page: Page) {
  await page.goto("/settings/server");
  await expect(page.locator("#workspace-name")).toBeVisible({ timeout: 60_000 });
}

test("the installation owner can correct a workspace name and recover from a missing plugin", async ({
  page,
  capture,
}) => {
  await open(page);
  await capture("workspace-list", open);
  async function invalid(each: Page) {
    const field = each.locator("#workspace-name");
    await field.fill("   ");
    await field.press("Enter");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toBeFocused();
  }
  await invalid(page);
  await capture("workspace-invalid", async (each) => {
    await open(each);
    await invalid(each);
  });
  // The smoke installation has no packaged plugin. Never start a gateway outside the dev home.
  async function failed(each: Page) {
    await each.locator("#workspace-name").fill("Studio");
    const provision = each.waitForResponse(/\/rpc\/workspaces\/create$/);
    await each.locator("#create-workspace").click();
    expect((await provision).status()).toBe(500);
    await expect(each.locator('#workspaces [role="alert"]')).toBeVisible();
    await expect(each.locator("#workspace-name")).toHaveValue("Studio");
    await expect(each.locator("#workspaces li").filter({ hasText: "Studio" })).toHaveCount(0);
  }
  await failed(page);
  await capture("workspace-provision-failed", async (each) => {
    await open(each);
    await failed(each);
  });
});
