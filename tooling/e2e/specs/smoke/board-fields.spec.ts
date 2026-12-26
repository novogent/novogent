import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { choose, selectNamed } from "../../src/controls.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

useDevelopmentBots();

// What a task says beyond its words, on the development Hermes: how soon it is started, the date it
// is put off until, the tasks it waits for and its files, set in the form that makes it and changed
// on its page. No card here is given to a Bot, so nothing runs. Elements are found by id, name and
// data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 240_000 });

const tag = randomBytes(3).toString("hex");
const NOTE = { name: "order.txt", mimeType: "text/plain", buffer: Buffer.from(`Two boxes ${tag}`) };
const made: string[] = [];

const idOf = (page: Page) => new URL(page.url()).pathname.split("/").at(-1) ?? "";
const priority = (page: Page, value: string) =>
  page.locator(`#card-plan input[type="radio"][value="${value}"]`);

/** Opens the form on a phone and names the task, held by nobody. */
async function startCard(page: Page, title: string) {
  await page.goto("/board");
  await page.locator('[data-action="add-card"]').first().click();
  const sheet = page.getByRole("dialog");
  await sheet.locator('input[name="title"]').fill(title);
  await choose(page, selectNamed(sheet, "bot"), "");
  return sheet;
}

async function opened(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/board\/(?:[\w-]{1,128}|c~[a-f0-9]{32})$/, { timeout: 60_000 });
  const id = idOf(page);
  made.push(id);
  return id;
}

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  for (const id of made)
    await rpc(stack, "board/move", { id, to: "archived" }, cookies).catch(() => undefined);
});

test("a task says when it is done and who checks it, and its page changes both", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const sheet = await startCard(page, `Smoke checked ${tag}`);
  const checker = selectNamed(sheet, "checkedBy");
  await expect(checker).toHaveCount(0);
  const points = sheet.locator('textarea[name="doneWhen"]');
  await points.fill("1\n2\n3\n4\n5\n6");
  await expect(points).toHaveAttribute("aria-invalid", "true");
  await points.fill(`- Every total is there ${tag}\n- The file opens`);
  const way = (value: string) => `label:has(> input[type="radio"][value="${value}"])`;
  await sheet.locator(way("plan")).click();
  // The closed list of the Bots stays mounted, so the option is looked up in the list this one opens.
  await checker.click();
  await expect(checker).toHaveAttribute("aria-expanded", "true");
  const list = (await checker.getAttribute("aria-controls")) ?? "";
  const bot = page.locator(`[id="${list}"] [role="option"][data-value^="b~"]`).first();
  const id = (await bot.getAttribute("data-value")) ?? "";
  await bot.click();
  await sheet.locator('button[type="submit"]').click();
  await opened(page);
  await expect(page.locator("#card-done-when li")).toHaveCount(2);
  await expect(page.locator(`[data-checked-by="${id}"]`)).toBeVisible();
  // How the Bot is to handle it is changed in place and outlives a reload.
  await expect(page.locator('#card-handling [data-handling="plan"]')).toBeVisible();
  const saved = page.waitForResponse(/\/rpc\/board\/edit/);
  await page.locator(`#card-handling ${way("prepare")}`).click();
  await saved;
  await page.reload();
  await expect(page.locator('#card-handling [data-handling="prepare"]')).toBeVisible();

  // Without a point nobody checks it.
  await page.locator('[data-action="edit-card"]').click();
  const edit = page.getByRole("dialog");
  await edit.locator('textarea[name="doneWhen"]').fill("");
  await expect(selectNamed(edit, "checkedBy")).toHaveCount(0);
  await edit.locator('button[type="submit"]').click();
  await expect(page.locator("#card-done-when")).toHaveCount(0);
});

test("several tasks are picked and archived at once, and one Undo brings them back", async ({
  page,
  stack,
  owner,
}) => {
  const { cookies } = await owner.session();
  const ids: string[] = [];
  for (const name of ["Smoke pick one", "Smoke pick two"]) {
    const input = { title: `${name} ${tag}`, botId: null };
    const { id } = (await rpc(stack, "board/create", input, cookies)) as { id: string };
    made.push(id);
    ids.push(id);
  }
  const statuses = () =>
    Promise.all(
      ids.map(
        async (id) =>
          ((await rpc(stack, "board/card", { id }, cookies)) as { status: string }).status,
      ),
    );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/board?column=ready");
  await page.locator('[data-action="board-menu"]').click();
  await page.locator('[data-action="select-cards"]').click();
  const bar = page.locator("[data-selection-bar]");
  await expect(bar.locator('[data-action="archive-picked"]')).toBeDisabled();
  // A press on the card picks it, and so does its own mark.
  await page.locator(`[id="card-${ids[0]}"]`).click();
  await page.locator(`input[data-pick="${ids[1]}"]`).check({ force: true });
  await expect(page).toHaveURL(/\/board\?column=ready$/);
  await bar.locator('[data-action="archive-picked"]').click();
  await expect(bar).toHaveCount(0);
  await expect.poll(statuses).toEqual(["archived", "archived"]);
  await page.locator("[data-sonner-toast]").first().locator("[data-action]").click();
  await expect.poll(statuses).toEqual(["ready", "ready"]);

  // The archive holds a card put away, found by its words.
  await rpc(stack, "board/move", { id: ids[1], to: "archived" }, cookies);
  await page.locator('[data-action="board-menu"]').click();
  await page.locator('[data-action="open-archive"]').click();
  const archive = page.getByRole("dialog");
  await archive.locator('input[name="archive-search"]').fill(`pick two ${tag}`);
  await expect(archive.locator("[data-archived]")).toHaveCount(1);
  await expect(archive.locator(`[data-archived="${ids[1]}"]`)).toBeVisible();
  await archive.locator("[data-archived]").click();
  await expect(page).toHaveURL(new RegExp(`/board/${ids[1]}`));
});

test("sending finished work back names the later tasks first, and Undo puts them back", async ({
  page,
  stack,
  owner,
}) => {
  const { cookies } = await owner.session();
  const add = async (title: string, waitsOn: string[]) => {
    const input = { title: `${title} ${tag}`, botId: null, waitsOn };
    const { id } = (await rpc(stack, "board/create", input, cookies)) as { id: string };
    made.push(id);
    return id;
  };
  const statusOf = async (id: string) =>
    ((await rpc(stack, "board/card", { id }, cookies)) as { status: string }).status;
  const first = await add("Smoke numbers", []);
  const second = await add("Smoke proposal", [first]);
  const third = await add("Smoke invoice", [second]);
  for (const id of [first, second])
    await rpc(stack, "board/move", { id, to: "done", reason: `Ready ${tag}` }, cookies);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/board/${first}`);
  await page.locator('[data-action="move-card"]').click();
  await page.locator('[data-move="send-back"]').click();
  const sheet = page.getByRole("dialog");
  const later = sheet.locator("#send-back-later");
  await expect(later).toContainText(`Smoke proposal ${tag}`);
  await expect(later).toContainText(`Smoke invoice ${tag}`);
  expect(await statusOf(first)).toBe("done");
  await expect(sheet.locator('[data-action="confirm-send-back"]')).toBeDisabled();
  await sheet.locator('input[name="reason"]').fill(`A total is wrong ${tag}`);
  await sheet.locator('[data-action="confirm-send-back"]').click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator("#card-comments")).toContainText(`A total is wrong ${tag}`);
  expect(await statusOf(second)).toBe("todo");

  await page.locator("[data-sonner-toast]").first().locator("[data-action]").click();
  await expect.poll(() => statusOf(second), { timeout: 30_000 }).toBe("done");
  expect(await statusOf(first)).toBe("done");
  expect(await statusOf(third)).toBe("ready");
});

test("a task is made with its priority, date, waits and files, and its page changes each", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const plain = await startCard(page, `Smoke first ${tag}`);
  await plain.locator('button[type="submit"]').click();
  const first = await opened(page);
  // A second task to choose from: the control goes once no task is left to wait for.
  const spare = await startCard(page, `Smoke spare ${tag}`);
  await spare.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(new RegExp(`${first}$`));
  const second = await opened(page);

  const sheet = await startCard(page, `Smoke fields ${tag}`);
  await sheet.locator("#new-card-files").setInputFiles(NOTE);
  await sheet.locator('input[type="radio"][value="high"]').check({ force: true });
  await choose(page, sheet.locator('[data-action="add-wait"]'), first);
  await sheet.getByRole("switch").first().click();
  await expect(sheet.locator('[role="group"] [role="combobox"]').first()).toBeVisible();
  await sheet.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(new RegExp(`${second}$`));
  const id = await opened(page);

  const until = page.locator("#card-plan [data-until]");
  await expect(until).toHaveAttribute("data-until", /^\d+$/);
  await expect(priority(page, "high")).toBeChecked();
  await expect(page.locator(`#card-links-waitsOn li[data-link="${first}"]`)).toBeVisible();
  const file = page.locator(`#card-files li[data-card-file="${NOTE.name}"]`);
  await expect(file).toBeVisible();
  await capture("card-fields", async (each) => {
    await each.goto(`/board/${id}`);
    await expect(each.locator(`#card-files li[data-card-file="${NOTE.name}"]`)).toBeVisible({
      timeout: 60_000,
    });
  });

  // The page changes what the form set.
  // The words are what a finger meets; the radio itself is a hidden pixel something may cover.
  await page
    .locator("#card-plan label", { has: page.locator('input[type="radio"][value="low"]') })
    .click();
  await expect(priority(page, "low")).toBeChecked();
  await page.locator('#card-links-waitsOn [data-action="remove-wait"]').click();
  await expect(page.locator(`#card-links-waitsOn li[data-link="${first}"]`)).toHaveCount(0);
  await page.locator('[data-action="put-off"]').click();
  await page.locator('[data-action="save-put-off"]').click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(until).toHaveAttribute("data-until", /^\d+$/);

  // A file taken off comes back whole with Undo.
  await file.locator('[data-action="remove-file"]').click();
  await expect(file).toHaveCount(0);
  await page
    .locator("[data-sonner-toast]", { hasText: NOTE.name })
    .locator("[data-action]")
    .click();
  await expect(file).toBeVisible();

  await page.reload();
  await expect(priority(page, "low")).toBeChecked({ timeout: 60_000 });
  await expect(file).toBeVisible();

  // Two tasks cannot be made to wait for each other: the list leaves out the one that waits already.
  const other = await startCard(page, `Smoke other ${tag}`);
  await other.locator('button[type="submit"]').click();
  const third = await opened(page);
  await page.goto(`/board/${id}`);
  await choose(page, page.locator('#card-links-waitsOn [data-action="add-wait"]'), first);
  await expect(page.locator(`#card-links-waitsOn li[data-link="${first}"]`)).toBeVisible();
  await page.goto(`/board/${first}`);
  await expect(page.locator(`li[data-link="${id}"]`)).toBeVisible();
  await page.locator('#card-links-waitsOn [data-action="add-wait"]').click();
  await expect(page.locator(`[role="option"][data-value="${third}"]`)).toBeVisible();
  await expect(page.locator(`[role="option"][data-value="${id}"]`)).toHaveCount(0);
});
