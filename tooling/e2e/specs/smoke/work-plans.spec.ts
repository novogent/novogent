import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { choose, selectNamed } from "../../src/controls.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// Work in parts on the development Hermes with the fake model. The owner sets up a kind of work with
// two steps from the board, starts one, and its first step's page shows the plan as one line that
// opens to the steps. Stop holds what is open, Resume lets it go on, and Hermes gives the second
// step to its Bot once the first is done. A Bot asked in chat puts a choice under its comment on a
// card, and one press does it. Elements are found by id, name and data attributes.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const KIND = `Smoke post ${tag}`;
const made: string[] = [];
let kindId = "";

const part = (page: Page, number: number) => page.locator(`[data-plan] li[data-part="${number}"]`);

async function openKinds(page: Page): Promise<void> {
  await page.goto("/board");
  await page.locator('[data-action="board-menu"]').click();
  await page.locator('[data-action="open-kinds"]').click();
  await expect(page.getByRole("dialog").locator('[data-action="add-kind"]')).toBeVisible({
    timeout: 60_000,
  });
}

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  for (const id of made)
    await rpc(stack, "board/move", { id, to: "archived" }, cookies).catch(() => undefined);
  if (kindId) await rpc(stack, "workKinds/remove", { id: kindId }, cookies).catch(() => undefined);
});

test("a choice under a Bot's comment does what it says at one press, and Undo takes it back", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const card = { title: `Smoke choice ${tag}`, body: "", botId: null, goalMode: false };
  const { id } = (await rpc(stack, "board/create", card, cookies, 60_000)) as { id: string };
  made.push(id);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/bots/${fixtures.ada}`);
  const input = JSON.stringify({ id, text: `Ready ${tag}.`, choices: [{ do: "done" }] });
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  await composer.fill(`Offer it [[scenario: action cardChoices.offer|${input}]]`);
  await composer.press("Enter");
  await expect(page.getByRole("log").locator("article").last()).toContainText("choice-", {
    timeout: 120_000,
  });

  const open = async (each: Page) => {
    await each.goto(`/board/${id}`);
    await expect(each.locator('[data-action="press-choice"]')).toBeVisible({ timeout: 60_000 });
  };
  await open(page);
  await capture("card-choices", open);
  await page.locator('[data-action="press-choice"]').click();
  await expect(page.locator("#card-standing [data-status]")).toHaveAttribute(
    "data-status",
    "done",
    {
      timeout: 60_000,
    },
  );
  await page.locator('[data-action="undo-choice"]').click();
  await expect(page.locator("#card-standing [data-status]")).not.toHaveAttribute(
    "data-status",
    "done",
    { timeout: 60_000 },
  );
});

test("a kind of work is set up once, and a piece of it walks its steps", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openKinds(page);
  const sheet = page.getByRole("dialog");
  await sheet.locator('[data-action="add-kind"]').click();
  // Every field of a step is needed; the form says so instead of sending it.
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet.locator('input[name="kind"]')).toHaveAttribute("aria-invalid", "true");
  await capture("kind-required", async (each) => {
    await openKinds(each);
    await each.getByRole("dialog").locator('[data-action="add-kind"]').click();
    await each.getByRole("dialog").locator('button[type="submit"]').click();
  });
  await sheet.locator('input[name="kind"]').fill(KIND);
  for (const [number, name, bot] of [
    [1, "Draft", fixtures.ada],
    [2, "Edit", fixtures.bora],
  ] as const) {
    await sheet.locator(`input[name="step-${number}"]`).fill(name);
    await choose(page, selectNamed(sheet, `step-bot-${number}`), bot);
    await sheet.locator(`textarea[name="step-instruction-${number}"]`).fill(`Do the ${name}.`);
  }
  await sheet.locator('button[type="submit"]').click();
  const row = sheet.locator("li[data-kind]").filter({ hasText: KIND });
  await expect(row).toBeVisible({ timeout: 30_000 });
  kindId = (await row.getAttribute("data-kind")) ?? "";
  await capture("kinds", openKinds);

  await row.locator('[data-action="start-kind"]').click();
  await sheet.locator('input[name="title"]').fill(`Spring ${tag}`);
  await sheet.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/board\/[\w~-]+$/, { timeout: 60_000 });
  const first = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  made.push(first);
  await expect(page.locator("[data-plan] li[data-dot]")).toHaveCount(2, { timeout: 60_000 });
  await page.locator('[data-action="open-plan"]').click();
  await expect(part(page, 1)).toBeVisible();
  const second = await part(page, 2).locator("a").getAttribute("href");
  made.push(second?.split("/").at(-1) ?? "");

  // The fake model may finish a step before the press, so only what is still open is held.
  await page.locator('[data-action="stop-plan"]').click();
  await expect(part(page, 2)).toHaveAttribute("data-state", "held", { timeout: 60_000 });
  await page.locator('[data-action="resume-plan"]').click();
  await expect(part(page, 1)).toHaveAttribute("data-state", "done", { timeout: 120_000 });
  await expect(part(page, 2)).toHaveAttribute("data-state", "done", { timeout: 120_000 });
  await expect(page.locator('[data-action="stop-plan"]')).toHaveCount(0);
  await capture("plan-done", async (each) => {
    await each.goto(`/board/${first}`);
    await each.locator('[data-action="open-plan"]').click();
    await expect(part(each, 2)).toBeVisible({ timeout: 60_000 });
  });
});
