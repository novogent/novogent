import { type Page } from "@playwright/test";

import { expect, test, useDevelopmentBots } from "../../src/test.ts";

// A notice that comes while a sheet is open: it stands over the sheet, inside what the sheet leaves
// pressable, and goes back to the page when the sheet closes.

const bots = useDevelopmentBots();
const tag = crypto.randomUUID().slice(0, 6);

test.describe.configure({ timeout: 180_000 });

const failed = (page: Page) => page.locator('[data-sonner-toast][data-type="error"]');
const sheet = (page: Page) => page.locator("dialog[open]");

for (const width of [390, 1280])
  test(`a save that fails in a sheet says so over the sheet at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const words = `Over ${width} ${tag}`;
    await page.goto(`/bots/${bots.ada}`);
    const box = page.locator("#composer");
    await box.fill(words, { timeout: 60_000 });
    await page.locator('[data-composer="add"]').click();
    await page.locator('[data-composer="save-this"]').click();
    await box.fill("");
    await page.locator('[data-composer="add"]').click();
    await page.locator('[data-composer="saved"]').click();
    // A notice is a list item of the dialog too, so the row is looked for in the list.
    const row = sheet(page).locator("[data-saved-messages] li", { hasText: words });
    await row.locator("[data-saved-menu]").click({ timeout: 60_000 });
    await page.locator('[data-action="edit-saved"]').click();

    await page.route(/\/rpc\/saved\/change/, (route) => route.abort());
    await page.locator('[data-action="save-saved"]').click();
    await expect(failed(page)).toBeVisible({ timeout: 30_000 });
    // A trial press fails where the sheet covers the notice or leaves it inert.
    await failed(page).click({ trial: true, timeout: 5_000 });
    await expect(sheet(page).locator("[data-toast-layer]")).toHaveCount(1);
    // A notice stays while the pointer is on it, and on a phone's width it covers the row's menu.
    await sheet(page).locator('[name="saved-name"]').hover();
    await page.unroute(/\/rpc\/saved\/change/);

    await page.keyboard.press("Escape");
    // Deleting keeps the list open, with the way back over it.
    await row.locator("[data-saved-menu]").click();
    await page.locator('[data-action="remove-saved"]').click();
    await expect(row).toHaveCount(0);
    await page
      .locator("[data-sonner-toast]", { hasText: words })
      .locator("button[data-action]")
      .click();
    await expect(row).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.locator("body > [data-toast-layer]")).toHaveCount(1);
  });
