import type { Page } from "@playwright/test";

import {
  AVATAR_EXPRESSIONS,
  AVATAR_SHAPES,
  AVATAR_SKIN_SERIES,
  AVATAR_VOICE_LOOKS,
} from "@novogent/avatar";

import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The drawer a Bot's drawn look is edited in, with the real engine: every shape, every skin and
// every expression, shown on the live preview. Nothing here is saved; bot-page.spec.ts saves a look
// and reads it back from Hermes.

const drawer = (page: Page) => page.locator("dialog[data-avatar-drawer]");
const preview = (page: Page) => drawer(page).locator(".ng-face").first();
const section = async (page: Page, name: string) => {
  await drawer(page).locator(`[data-avatar-tab="${name}"]`).click();
  await expect(drawer(page).locator(`[data-section="${name}"]`)).toBeVisible();
};

async function openDrawer(page: Page): Promise<void> {
  await page.goto(`/bots/${fixtures.ada}/about`);
  await page.locator('main #look button[name="edit-look"]').click({ timeout: 60_000 });
  await expect(preview(page), "the engine draws the preview").toHaveAttribute("data-live", "true", {
    timeout: 30_000,
  });
}

test("every shape is worn flat and in 3D, and undo brings back the look the drawer opened with", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openDrawer(page);
  const opened = (await preview(page).getAttribute("data-shape")) ?? "";
  for (const view of ["3d", "2d"]) {
    // The label takes the press; its input is only for a screen reader and the keyboard.
    await drawer(page).locator(`label:has(input[value="${view}"])`).click();
    await expect(drawer(page).locator(`input[value="${view}"]`)).toBeChecked();
    for (const shape of AVATAR_SHAPES) {
      await drawer(page).locator(`[role="radio"]:has([data-shape-option="${shape}"])`).click();
      await expect(preview(page)).toHaveAttribute("data-shape", shape);
      await expect(preview(page), `${shape} stays live`).toHaveAttribute("data-live", "true");
    }
  }
  await drawer(page).locator('button[name="undo-look"]').click();
  await expect(preview(page)).toHaveAttribute("data-shape", opened);
  await expect(drawer(page).locator('button[name="undo-look"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("every skin has a name and a picture of itself, and the preview wears the one chosen", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await openDrawer(page);
  await section(page, "skin");
  for (const [at, { id, skins }] of AVATAR_SKIN_SERIES.entries()) {
    await drawer(page).locator('[data-name="skin-series"]').click();
    await page.getByRole("option").nth(at).click();
    await expect(page.getByRole("listbox"), "the list is gone").toHaveCount(0);
    const grid = drawer(page).locator('[role="radiogroup"]:has([data-skin-option])');
    const options = grid.getByRole("radio");
    await expect(options, id).toHaveCount(skins.length);
    const names = await options.evaluateAll((all) =>
      all.map((each) => each.getAttribute("aria-label") ?? ""),
    );
    expect(
      names.filter((name, index) => !name || name === skins[index]),
      `${id}: skins with no name`,
    ).toEqual([]);
    await expect(grid.locator("img.ng-face-painted"), `${id}: every skin is painted`).toHaveCount(
      skins.length,
      { timeout: 60_000 },
    );
  }
  const last = AVATAR_SKIN_SERIES.at(-1)?.skins[0] ?? "";
  await drawer(page).locator(`[role="radio"]:has([data-skin-option="${last}"])`).click();
  await expect(preview(page)).toHaveAttribute("data-skin", last);
});

test("every expression plays on the preview, which comes back to rest", async ({ page }) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openDrawer(page);
  await section(page, "expressions");
  const begun = async (expression: string) => {
    // At rest first: going from one waiting loop to the next is a single action to the engine.
    await drawer(page).locator('[data-expression="idle"]').click();
    await preview(page)
      .locator("ng-avatar")
      .evaluate((face) => {
        const began = new Promise<string>((resolve) => {
          setTimeout(() => resolve("nothing"), 15_000);
          const on = (event: Event) => {
            const { action, phase } = (event as CustomEvent<{ action: string; phase: string }>)
              .detail;
            if (phase !== "start") return;
            face.removeEventListener("action-state", on);
            resolve(action);
          };
          face.addEventListener("action-state", on);
        });
        Object.assign(window, { began });
      });
    await drawer(page).locator(`[data-expression="${expression}"]`).click();
    return page.evaluate(() => (window as unknown as { began: Promise<string> }).began);
  };
  for (const expression of AVATAR_EXPRESSIONS) {
    if (expression === "idle") continue;
    const action = await begun(expression);
    expect(expression.startsWith(action), `${expression} played ${action}`).toBe(true);
  }
  await expect(preview(page), "speaking and listening end").toHaveAttribute("data-state", "idle", {
    timeout: 15_000,
  });
  expect(errors).toEqual([]);
});

test("a moment takes another expression and the voice another colour, and a new Bot keeps its form open", async ({
  page,
}) => {
  await page.goto("/bots/new?start=researcher");
  await page.locator('button[name="edit-look"]').click({ timeout: 60_000 });
  await section(page, "expressions");
  const moments = drawer(page).locator("ul").getByRole("combobox");
  await moments.first().click();
  await page.getByRole("option").nth(2).click();
  await expect(drawer(page).locator('button[name="reset-moments"]')).toBeVisible();
  await drawer(page).locator('button[name="reset-moments"]').click();
  await expect(drawer(page).locator('button[name="reset-moments"]')).toHaveCount(0);
  await section(page, "behaviour");
  const voice = AVATAR_VOICE_LOOKS[1];
  await drawer(page).locator(`[role="radio"]:has([data-voice-look="${voice}"])`).click();
  await expect(preview(page), "the voice is shown talking").toHaveAttribute(
    "data-state",
    "speaking",
  );
  await drawer(page).locator('button[name="look-done"]').click();
  await expect(drawer(page)).toHaveCount(0);
  await expect(page, "nothing is made until the form is sent").toHaveURL(/\/bots\/new/);
});

test("each section reads well on a phone in light and dark", async ({ capture }) => {
  test.setTimeout(300_000);
  for (const name of ["shape", "skin", "face", "expressions", "behaviour"])
    await capture(`avatar-${name}`, async (each) => {
      await openDrawer(each);
      await section(each, name);
    });
});
