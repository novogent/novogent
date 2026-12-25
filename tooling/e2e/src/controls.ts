import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Picks `value` in a Novogent `Select` (`@novogent/ui/components/select`): opens its list from the
 * trigger, chooses the option in the list the trigger controls, and waits until the list is gone,
 * when Base UI has given focus back to the trigger. Base UI keeps a closed list mounted, so an
 * option is looked up in the open list, never page-wide.
 */
export async function choose(page: Page, field: Locator, value: string): Promise<void> {
  await field.click();
  await expect(field).toHaveAttribute("aria-expanded", "true");
  const list = await field.getAttribute("aria-controls");
  if (!list) throw new Error("The select opened no list.");
  // A long list is a dialog around its search field; a screen reader says the dialog's name.
  if ((await page.locator(`[id="${list}"]`).getAttribute("role")) === "dialog")
    await expect(page.locator(`[id="${list}"]`)).toHaveAccessibleName(/\S/);
  await page.locator(`[id="${list}"] [role="option"][data-value="${value}"]`).click();
  await expect(field).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(`[id="${list}"]`)).toBeHidden();
}

/** The trigger of the `Select` whose form name is `name`, inside `scope`. */
export const selectNamed = (scope: Page | Locator, name: string): Locator =>
  scope.locator(`[role="combobox"][data-name="${name}"]`);

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Sets a `TimeField` named `name` to `time` ("07:30"), with its half of the day when the page's
 * language reads a 12-hour clock.
 */
export async function chooseTime(
  page: Page,
  scope: Page | Locator,
  name: string,
  time: string,
): Promise<void> {
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const half = selectNamed(scope, `${name}-half`);
  const twelve = (await half.count()) > 0;
  await choose(page, selectNamed(scope, `${name}-hour`), pad(twelve ? hour % 12 : hour));
  await choose(page, selectNamed(scope, `${name}-minute`), pad(minute));
  if (twelve) await choose(page, half, hour >= 12 ? "pm" : "am");
}

/** The page's loading rows on screen; a page keeps those of its parts unseen until it shows them. */
export const busy = (page: Page) =>
  page.locator('main [role="status"][aria-busy="true"]').filter({ visible: true });
