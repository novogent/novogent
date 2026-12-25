import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { expect, test } from "../../src/test.ts";

// The data the company relies on (ADR-024): one a Bot keeps stands on the page with its age, its
// sheet changes how old it may get, and taken off the list it is gone from the page. Elements are
// found by id, name, value and data attributes, never by translated text.

test.describe.configure({ timeout: 180_000 });

const tag = randomBytes(3).toString("hex");
const row = (page: Page, id: string) => page.locator(`main button#${id}`);

test("a person reads a dataset, changes how old it may get and takes it off the list", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const keeper = await createBot(
    stack,
    { profileName: `data-${tag}`, name: `Data ${tag}`, hue: 200, role: "", soul: "" },
    cookies,
  );
  await page.goto("/company/data");
  await expect(page.locator("#data-empty")).toBeVisible({ timeout: 60_000 });
  await capture("data-empty", async (each) => {
    await each.goto("/company/data");
    await expect(each.locator("#data-empty")).toBeVisible({ timeout: 60_000 });
  });

  const { id } = (await rpc(
    stack,
    "data/save",
    {
      title: `Suppliers ${tag}`,
      about: "Every supplier with its prices",
      source: "The suppliers' price mails",
      keeper,
      validHours: 36,
    },
    cookies,
  )) as { id: string };
  // The page hears of it by itself.
  await expect(row(page, id)).toContainText(`Suppliers ${tag}`, { timeout: 30_000 });
  await row(page, id).click();
  await expect(page.locator('[data-action="save-dataset"]')).toBeDisabled();
  await capture("data-open", async (each) => {
    await each.goto("/company/data");
    await row(each, id).click();
    await expect(each.locator('[data-action="save-dataset"]')).toBeVisible({ timeout: 30_000 });
  });
  await page.getByRole("dialog").getByRole("combobox").nth(1).click();
  await page.getByRole("option").first().click();
  await page.locator('[data-action="save-dataset"]').click();
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 30_000 });
  const saved = (await rpc(stack, "data/list", undefined, cookies)) as {
    id: string;
    validHours: number;
  }[];
  expect(saved.find((each) => each.id === id)?.validHours).toBe(24);

  await row(page, id).click();
  await page.locator('[data-action="remove-dataset"]').click();
  await expect(row(page, id)).toHaveCount(0, { timeout: 30_000 });
});
