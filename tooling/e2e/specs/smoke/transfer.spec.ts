import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

import type { Page } from "@playwright/test";

import { developmentBots, rpc, type StateCookie } from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// Moving the workspace (ADR-024) on the development Hermes. The owner reaches the page from
// Settings, exports the company's settings as a file and imports one that adds a goal and names a
// Bot this installation lacks, which the owner maps before any changes; a file that is not settings is refused.
// Elements are found by id, name, value and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 240_000 });

const tag = randomBytes(3).toString("hex");
const GOAL = `Smoke move ${tag}`;
const GHOST = `b~${randomBytes(16).toString("hex")}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const toast = (page: Page) => page.locator("[data-sonner-toast]");

async function openTransfer(page: Page): Promise<void> {
  await page.goto("/settings/company");
  await page.locator('main a[href="/settings/transfer"]').click();
  await expect(page.locator("#export-settings")).toBeVisible({ timeout: 60_000 });
}

/** The goals' ids by title, for the clean-up. */
async function goalIds(stack: StackUrls, cookies: readonly StateCookie[]): Promise<string[]> {
  const state = await rpc(stack, "goals/state", undefined, cookies);
  const goals = isRecord(state) && Array.isArray(state.goals) ? state.goals : [];
  return goals.flatMap((each) =>
    isRecord(each) && each.title === GOAL && typeof each.id === "string" ? [each.id] : [],
  );
}

test("the owner exports the settings and imports a file, which names a Bot it lacks", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  await openTransfer(page);
  const saved = page.waitForEvent("download");
  await page.locator("#export-settings").click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe("novogent-settings.json");
  const exported: unknown = JSON.parse(await readFile(await download.path(), "utf8"));
  if (!isRecord(exported) || !Array.isArray(exported.goals)) throw new Error("No settings file.");
  expect(exported.kind).toBe("novogent-settings");

  const file = {
    ...exported,
    labels: { [GHOST]: "transferred" },
    goals: [
      ...exported.goals,
      { title: GOAL, target: 40, unit: "orders", sourceFile: null, projects: ["Shop"] },
    ],
    bots: [{ id: GHOST, reportsTo: null, keeps: "The ledger" }],
  };
  try {
    await page.locator('input[name="settings-file"]').setInputFiles({
      name: "novogent-settings.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(file)),
    });
    const result = page.locator("#settings-imported");
    const match = page.locator("#settings-mapping");
    await expect(match).toContainText(GHOST, { timeout: 60_000 });
    await expect(page.locator("#apply-settings")).toBeDisabled();
    expect(await goalIds(stack, cookies)).toHaveLength(0);
    const { ada } = await developmentBots(stack, owner);
    await match.getByRole("combobox").click();
    await page.locator(`[role="option"][data-value="${ada}"]`).click();
    await page.locator("#apply-settings").click();
    await expect(result).toBeVisible({ timeout: 60_000 });
    expect(await goalIds(stack, cookies)).toHaveLength(1);
    await capture("transfer-imported", async (each) => {
      await openTransfer(each);
    });

    // A file that is not settings is refused, and nothing changes.
    await page.locator('input[name="settings-file"]').setInputFiles({
      name: "notes.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"kind":"something-else"}'),
    });
    await expect(toast(page).and(page.locator('[data-type="error"]'))).toBeVisible({
      timeout: 30_000,
    });
  } finally {
    for (const id of await goalIds(stack, cookies))
      await rpc(stack, "goals/archive", { id }, cookies).catch(() => undefined);
  }
});
