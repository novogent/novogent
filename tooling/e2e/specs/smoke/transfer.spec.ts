import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";

import type { Page } from "@playwright/test";

import {
  createInvitationToken,
  developmentBots,
  newCredentials,
  Refused,
  rpc,
  signUp,
  type StateCookie,
} from "../../src/account.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { expect, test } from "../../src/test.ts";

// Move and hand over (ADR-024, ADR-023) on the development Hermes. The owner reaches the page from
// Settings, exports the company's settings as a file and imports one that adds a goal and names a
// Bot this installation lacks, which the owner maps before any changes; a file that is not settings is refused. Then
// an owner makes an invited person an owner and a member again.
// Elements are found by id, name, value and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 240_000 });

const tag = randomBytes(3).toString("hex");
const PERSON = `Smoke heir ${tag}`;
const GOAL = `Smoke move ${tag}`;
const GHOST = `b~${randomBytes(16).toString("hex")}`;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

let heir: StateCookie[] = [];

const toast = (page: Page) => page.locator("[data-sonner-toast]");

async function openTransfer(page: Page): Promise<void> {
  await page.goto("/settings/company");
  await page.locator('main a[href="/settings/transfer"]').click();
  await expect(page.locator("#export-settings")).toBeVisible({ timeout: 60_000 });
}

async function isOwner(stack: StackUrls, cookies: readonly StateCookie[]): Promise<boolean> {
  const status = await rpc(stack, "access/status", undefined, cookies);
  return isRecord(status) && status.superadmin === true;
}

/** The goals' ids by title, for the clean-up. */
async function goalIds(stack: StackUrls, cookies: readonly StateCookie[]): Promise<string[]> {
  const state = await rpc(stack, "goals/state", undefined, cookies);
  const goals = isRecord(state) && Array.isArray(state.goals) ? state.goals : [];
  return goals.flatMap((each) =>
    isRecord(each) && each.title === GOAL && typeof each.id === "string" ? [each.id] : [],
  );
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  const token = await createInvitationToken(stack, cookies, PERSON);
  heir = await signUp(stack, newCredentials(PERSON), token);
});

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

test("an owner makes an invited person an owner, who is made a member again", async ({
  page,
  stack,
  owner,
}) => {
  const { cookies } = await owner.session();
  const chart = await rpc(stack, "organization/chart", undefined, cookies);
  const members = isRecord(chart) && Array.isArray(chart.members) ? chart.members : [];
  const person = members.find((each) => isRecord(each) && each.name === PERSON);
  if (!isRecord(person) || typeof person.ref !== "string") throw new Error("No invited person.");
  const heirId = person.ref;
  const refused = await rpc(stack, "transfer/setOwner", { userId: heirId, owner: true }, heir).then(
    () => null,
    (error: unknown) => (error instanceof Refused ? error.code : String(error)),
  );
  expect(refused, "a member cannot make themselves an owner").toBe("FORBIDDEN");

  try {
    await openTransfer(page);
    const row = page.locator(`#owner-${heirId}`);
    await row.getByRole("switch").click();
    await expect(row.getByRole("switch")).toHaveAttribute("aria-checked", "true", {
      timeout: 30_000,
    });
    expect(await isOwner(stack, heir), "the person picked is an owner").toBe(true);
    expect(await isOwner(stack, cookies), "and so is the one who picked").toBe(true);
    await row.getByRole("switch").click();
    await expect(row.getByRole("switch")).toHaveAttribute("aria-checked", "false", {
      timeout: 30_000,
    });
  } finally {
    if (await isOwner(stack, heir))
      await rpc(stack, "transfer/setOwner", { userId: heirId, owner: false }, cookies);
  }
  expect(await isOwner(stack, heir)).toBe(false);
  expect(await isOwner(stack, cookies), "the run's owner stays one").toBe(true);
});
