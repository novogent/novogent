import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { rpc, type StateCookie } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { busy, choose, selectNamed } from "../../src/controls.ts";
import { devHermesHome, devHermesLocks } from "../../src/paths.ts";
import type { StackUrls } from "../../src/stack/stack.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The Board on the development Hermes with the fake model. A card opened in the app for a Bot goes
// to Hermes's Kanban board; Hermes's dispatcher hands it to the Bot, whose worker turn (the fake
// model's Kanban scenario) shows it, runs a command and completes it, and an open board follows it
// from column to column without a reload. A person comments on a card, parks it, gives it to a Bot
// and takes it back, blocks it with a reason, archives it and undoes that, and marks it done, each
// move answered by Hermes and written into the card's history. Elements are found by id, name and
// data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 240_000 });

const tag = randomBytes(3).toString("hex");
const WORKED = `Smoke card ${tag}`;
const MOVED = `Smoke moves ${tag}`;
const LIST = /\/rpc\/board\/list/;
const made: string[] = [];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** How many cards the board's columns hold. */
async function cardCount(stack: StackUrls, cookies: readonly StateCookie[]): Promise<number> {
  const board = await rpc(stack, "board/list", undefined, cookies, 60_000);
  if (!isRecord(board) || !Array.isArray(board.columns)) throw new Error("No board.");
  expect(board.offline).toEqual([]);
  return board.columns.reduce(
    (sum: number, column: unknown) =>
      sum + (isRecord(column) && Array.isArray(column.cards) ? column.cards.length : 0),
    0,
  );
}

const tile = (page: Page, id: string, status?: string) =>
  page.locator(`#board ${status ? `section[data-column="${status}"] ` : ""}[id="card-${id}"]`);
/** A column a card drops on: its lane in the wide frame, its pill over the one column on a phone. */
const column = (page: Page, status: string) =>
  page.locator(`#board section[data-column="${status}"], [data-filter="${status}"]`);
const standing = (page: Page) => page.locator("#card-standing [data-status]");
const history = (page: Page, kind: string) => page.locator(`#card-history li[data-kind="${kind}"]`);
const toast = (page: Page) => page.locator("[data-sonner-toast]");

/** The board moves a card optimistically. Check Hermes's reply before the next gesture. */
async function moveResponse(page: Page): Promise<unknown> {
  const response = await page.waitForResponse(/\/rpc\/board\/move/);
  return response.json();
}

async function moveTo(page: Page, to: string): Promise<void> {
  await page.locator('[data-action="move-card"]').click();
  await page.locator(`[data-move="${to}"]`).click();
}

/** Gives the open card to a Bot, or to nobody with "", from the picker under its title. */
async function assign(page: Page, botId: string): Promise<void> {
  await choose(page, page.locator('[data-action="assign-card"]'), botId);
}

/** Picks a card up with the mouse, moving it a little as a hand does, and holds it. */
async function pickUp(page: Page, id: string): Promise<void> {
  const card = tile(page, id);
  await card.scrollIntoViewIfNeeded();
  const from = await card.boundingBox();
  if (!from) throw new Error("The card is not on screen.");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 12, from.y + from.height / 2, { steps: 4 });
}

/** Carries a card over a column in small steps and holds it there. */
async function drag(page: Page, id: string, column: string): Promise<void> {
  await pickUp(page, id);
  const target = await page.locator(`#board section[data-column="${column}"]`).boundingBox();
  if (!target) throw new Error("The column is not on screen.");
  await page.mouse.move(target.x + target.width / 2, target.y + 60, { steps: 16 });
}

/** A new drag can start only once the previous drop has finished animating. */
async function release(page: Page): Promise<void> {
  await page.mouse.up();
  await expect(page.locator("#board section[data-drop]")).toHaveCount(0);
}

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  for (const id of made)
    await rpc(stack, "board/move", { id, to: "archived" }, cookies).catch(() => undefined);
});

test("a card opened in the app goes to its Bot, which picks it up and finishes it, live on an open board", async ({
  page,
  owner,
  stack,
  capture,
}, info) => {
  const { cookies } = await owner.session();
  const empty = (await cardCount(stack, cookies)) === 0;

  // A second tab of the same browser watches the board while the card is made on a phone.
  const watcher = await page.context().newPage();
  await watcher.goto("/board");
  if (empty) {
    await expect(watcher.locator("#board-empty")).toBeVisible({ timeout: 60_000 });
    await capture("board-empty", async (each) => {
      await each.goto("/board");
      await expect(each.locator("#board-empty")).toBeVisible({ timeout: 60_000 });
    });
  } else {
    await expect(watcher.locator("#board")).toBeVisible({ timeout: 60_000 });
    unreached(info, "board-empty", "the development Hermes shared with this run has open cards");
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator('#tab-bar a[href="/board"]').click();
  await expect(page.locator('#tab-bar a[href="/board"]')).toHaveAttribute("aria-current", "page");
  await page.locator('[data-action="add-card"]').first().click();
  const sheet = page.getByRole("dialog");
  // A card needs a name; the form says so instead of sending it.
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet.locator('input[name="title"]')).toHaveAttribute("aria-invalid", "true");
  await capture("new-card-required", async (each) => {
    await each.goto("/board");
    await each.locator('[data-action="add-card"]').first().click();
    await each.getByRole("dialog").locator('button[type="submit"]').click();
    await expect(each.getByRole("dialog").locator('input[name="title"]')).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  await sheet.locator('input[name="title"]').fill(WORKED);
  await sheet.locator('textarea[name="body"]').fill("Write two lines for the launch post.");
  await choose(page, selectNamed(sheet, "bot"), fixtures.bora);
  await sheet.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/board\/(?:[\w-]{1,128}|c~[a-f0-9]{32})$/, { timeout: 60_000 });
  const id = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  made.push(id);

  // Hermes's dispatcher hands the card to bora at once, and the open board follows it.
  await expect(tile(watcher, id, "running"), "the Bot picked the card up").toBeVisible({
    timeout: 90_000,
  });
  await expect(tile(watcher, id, "done"), "the Bot finished the card").toBeVisible({
    timeout: 90_000,
  });
  await expect(standing(page)).toHaveAttribute("data-status", "done", { timeout: 30_000 });
  await expect(history(page, "started")).toHaveCount(1);
  await expect(history(page, "completed")).toHaveCount(1);
  await expect(page.locator("#card-result")).toContainText(`Done: ${WORKED}`);
  await watcher.close();

  await capture("board", async (each) => {
    await each.goto("/board?column=done");
    await expect(tile(each, id, "done")).toBeVisible({ timeout: 60_000 });
  });
  await capture("card-done", async (each) => {
    await each.goto(`/board/${id}`);
    await expect(standing(each)).toHaveAttribute("data-status", "done", { timeout: 60_000 });
  });
});

test("a card Hermes gives up on says why, and goes back to its Bot when it is tried again without a note", async ({
  page,
  capture,
}) => {
  // Its folder cannot be made, so the first attempt fails, and the card allows no second one.
  const answer: unknown = JSON.parse(
    execFileSync(
      "hermes",
      [
        "kanban",
        "create",
        `Smoke failure ${tag}`,
        "--assignee",
        "bora",
        "--max-retries",
        "1",
      ].concat(["--workspace", "dir:/dev/null/novogent", "--created-by", "novogent-e2e", "--json"]),
      {
        env: {
          ...process.env,
          HERMES_HOME: devHermesHome,
          HERMES_GATEWAY_LOCK_DIR: devHermesLocks,
        },
        encoding: "utf8",
        timeout: 60_000,
      },
    ),
  );
  if (!isRecord(answer) || typeof answer.id !== "string") throw new Error("No card from Hermes.");
  const { id } = answer;
  made.push(id);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/board/${id}`);
  await expect(history(page, "gaveUp")).toHaveCount(1, { timeout: 120_000 });
  await expect(standing(page)).toHaveAttribute("data-status", "blocked");
  await capture("card-failed", async (each) => {
    await each.goto(`/board/${id}`);
    await expect(each.locator('[data-action="reply-card"]')).toBeVisible({ timeout: 60_000 });
  });
  // Nothing here sends for real, so the count is put into the server's own answer.
  await expect(page.locator("[data-maybe-sent]")).toHaveCount(0);
  await page.route(/\/rpc\/board\/card/, async (route) => {
    const response = await route.fetch();
    const read = (await response.json()) as { json: Record<string, unknown> };
    await route.fulfill({ response, json: { ...read, json: { ...read.json, sends: 1 } } });
  });
  await page.reload();
  await expect(page.locator("[data-maybe-sent]")).toBeVisible();
  await page.unroute(/\/rpc\/board\/card/);
  await page.locator('[data-action="reply-card"]').click();
  const sent = page.waitForResponse(/\/rpc\/hub\/answerCard/);
  await page.locator('[data-action="answer-card"]').click();
  expect((await sent).status()).toBe(200);
  await expect(history(page, "unblocked")).toHaveCount(1, { timeout: 30_000 });
});

test("a person comments on, parks, gives, blocks, archives and brings back a card, each answered by Hermes", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const created = await rpc(
    stack,
    "board/create",
    { title: MOVED, body: "Pick a cover for the launch post.", botId: null, goalMode: false },
    cookies,
    60_000,
  );
  if (!isRecord(created) || typeof created.id !== "string") throw new Error("No card.");
  const id = created.id;
  made.push(id);

  await page.goto(`/board/${id}`);
  await expect(standing(page)).toBeVisible({ timeout: 60_000 });

  // A comment goes in under the person's name, sent with Ctrl+Enter.
  await page.locator('textarea[name="comment"]').fill("Use the blue cover.");
  await page.locator('textarea[name="comment"]').press("Control+Enter");
  await expect(page.locator("#card-comments li")).toContainText("Use the blue cover.", {
    timeout: 30_000,
  });
  await expect(history(page, "commented")).toHaveCount(1);

  // Parked for later by keyboard: the menu opens on Enter and a move is chosen with Enter.
  await page.locator('[data-action="move-card"]').focus();
  await page.keyboard.press("Enter");
  await page.locator('[data-move="scheduled"]').press("Enter");
  await expect(standing(page)).toHaveAttribute("data-status", "scheduled", { timeout: 30_000 });
  // The menu hands focus back as it finishes closing; a list opened before then would lose it.
  await expect(page.getByRole("menu")).toHaveCount(0);

  // A parked card given to a Bot stays parked; taking it back leaves it on nobody.
  const assignee = page.locator('[data-action="assign-card"]');
  await assign(page, fixtures.ada);
  await expect(assignee).toHaveAttribute("data-value", fixtures.ada, { timeout: 30_000 });
  await expect(standing(page)).toHaveAttribute("data-status", "scheduled");
  await assign(page, "");
  await expect(assignee).toHaveAttribute("data-value", "", { timeout: 30_000 });

  // Up next, then waiting on a person with the reason Hermes keeps.
  await moveTo(page, "ready");
  await expect(standing(page)).toHaveAttribute("data-status", "ready", { timeout: 30_000 });
  await moveTo(page, "blocked");
  const sheet = page.getByRole("dialog");
  await sheet.locator("input").fill("Waiting for the logo");
  await sheet.locator('button[type="submit"]').click();
  await expect(standing(page)).toHaveAttribute("data-status", "blocked", { timeout: 30_000 });
  await expect(history(page, "blocked")).toContainText("Waiting for the logo");
  await capture("card-blocked", async (each) => {
    await each.goto(`/board/${id}`);
    await expect(standing(each)).toHaveAttribute("data-status", "blocked", { timeout: 60_000 });
  });

  // Archived, then undone from the toast: a blocked card comes back parked for later.
  await page.locator('[data-action="archive-card"]').click();
  await expect(standing(page)).toHaveAttribute("data-status", "archived", { timeout: 30_000 });
  await toast(page).last().locator("button").click();
  await expect(standing(page)).toHaveAttribute("data-status", "scheduled", { timeout: 30_000 });

  // Marked done by the person, which Hermes takes from up next with the person in its summary.
  await moveTo(page, "done");
  await expect(standing(page)).toHaveAttribute("data-status", "done", { timeout: 30_000 });
  await expect(history(page, "completed")).toHaveCount(1);

  // A phone shows one column at a time, the one whose pill is pressed; another pill shows another.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/board");
  const shown = page.locator("#board section[data-column]");
  await expect(shown).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-filter][aria-pressed="true"]')).toHaveAttribute(
    "data-filter",
    (await shown.getAttribute("data-column")) ?? "",
  );
  await page.locator('[data-filter="done"]').click();
  await expect(tile(page, id, "done")).toBeVisible({ timeout: 30_000 });

  // The board's own search keeps the tasks that hold the words and says when none does; Escape
  // clears the words, then closes the field and hands focus back to the magnifier.
  const searchDisc = page.locator('[data-action="search-cards"]');
  await searchDisc.click();
  const words = page.locator('input[name="card-search"]');
  await expect(words).toBeFocused();
  await words.fill(MOVED);
  await expect(tile(page, id, "done")).toBeVisible();
  await words.fill("no task holds these words");
  await expect(page.locator("#board-no-match")).toBeVisible();
  await words.press("Escape");
  await expect(tile(page, id, "done")).toBeVisible();
  await words.press("Escape");
  await expect(searchDisc).toBeFocused();
});

test("a comment reaches a Bot at work, and a changed task is the only one that gets done", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const old = `Smoke Ankara ${tag} [[hold]]`;
  const fresh = `Smoke Izmir ${tag}`;
  const created = await rpc(
    stack,
    "board/create",
    { title: old, body: "Find three hotels.", botId: fixtures.bora, goalMode: false },
    cookies,
    60_000,
  );
  if (!isRecord(created) || typeof created.id !== "string") throw new Error("No card.");
  const id = created.id;
  made.push(id);
  await page.goto(`/board/${id}`);
  await expect(standing(page)).toHaveAttribute("data-status", "running", { timeout: 90_000 });

  await page.locator('textarea[name="comment"]').fill("Near the sea.");
  await page.locator('[data-action="send-comment"]').click();
  await expect(page.locator("#card-comments li [data-read]")).toHaveCount(1, { timeout: 45_000 });

  await page.locator('[data-action="edit-card"]').click();
  const sheet = page.getByRole("dialog");
  await sheet.locator("input").first().fill(fresh);
  await sheet.locator('[data-action="save-card"]').click();
  await expect(sheet).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator("#card-result")).toContainText(`Done: ${fresh}`, { timeout: 120_000 });
  await expect(page.locator("#card-result")).not.toContainText(old);

  const change = history(page, "changed");
  await expect(change).toHaveCount(1);
  await change.locator("summary").click();
  await expect(change.locator('[data-version="before"]')).toContainText(old);
  await expect(change.locator('[data-version="after"]')).toContainText(fresh);
});

test("a card is dragged between columns Hermes allows, refused elsewhere, and moved from its menu by keyboard", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const created = await rpc(
    stack,
    "board/create",
    { title: `Smoke drag ${tag}`, body: "", botId: null, goalMode: false },
    cookies,
    60_000,
  );
  if (!isRecord(created) || typeof created.id !== "string") throw new Error("No card.");
  const id = created.id;
  made.push(id);
  // Up next on nobody holds still: Hermes promotes a card in To do on its next tick.
  await rpc(stack, "board/move", { id, to: "ready" }, cookies, 60_000);
  const start = "ready";

  // Wide enough for the sidebar and every column, so each drop lands on a column on screen. A drop
  // animates a copy of the card for a moment, so a landing is the card there exactly once.
  await page.setViewportSize({ width: 2800, height: 900 });
  await page.goto("/board");
  await expect(tile(page, id, start)).toHaveCount(1, { timeout: 60_000 });

  // Held over a column, the card lights the columns Hermes would take it in and fades the rest.
  await drag(page, id, "scheduled");
  await expect(page.locator('section[data-column="scheduled"]')).toHaveAttribute(
    "data-drop",
    "over",
  );
  await expect(page.locator('section[data-column="running"]')).toHaveAttribute(
    "data-drop",
    "refuses",
  );
  const parked = moveResponse(page);
  await release(page);
  expect(await parked).toMatchObject({ json: { id, status: "scheduled" } });
  await expect(tile(page, id, "scheduled"), "the drop moved the card").toHaveCount(1, {
    timeout: 30_000,
  });
  await expect(page, "letting go does not open the card").toHaveURL(/\/board$/);
  const undone = moveResponse(page);
  await toast(page).last().locator("button").click();
  expect(await undone).toMatchObject({ json: { id, status: start } });
  await expect(tile(page, id, start), "the toast undid the move").toHaveCount(1, {
    timeout: 30_000,
  });

  // Only Hermes's dispatcher starts work, so a drop on In progress leaves the card where it was.
  await drag(page, id, "running");
  await expect(column(page, "running")).toHaveAttribute("data-drop", "refuses");
  await expect(page.locator('#board section[data-drop="over"]')).toHaveCount(0);
  await release(page);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(tile(page, id, start)).toHaveCount(1);
  await expect(tile(page, id, "running")).toHaveCount(0);

  // A drop on Needs you asks what the card waits for.
  await drag(page, id, "blocked");
  await expect(column(page, "blocked")).toHaveAttribute("data-drop", "over");
  await release(page);
  const sheet = page.getByRole("dialog");
  const reason = "Waiting for the price list";
  await sheet.locator("input").fill(reason);
  const blocked = moveResponse(page);
  await sheet.locator('button[type="submit"]').click();
  expect(await blocked).toMatchObject({
    json: {
      id,
      status: "blocked",
      history: expect.arrayContaining([
        expect.objectContaining({ kind: "blocked", detail: reason }),
      ]),
    },
  });
  await expect(sheet).toHaveCount(0);
  await expect(tile(page, id, "blocked")).toHaveCount(1, { timeout: 30_000 });

  // The card's menu moves it without a pointer: Tab from the card to its menu, Enter, a move.
  await tile(page, id).focus();
  await page.keyboard.press("Tab");
  await expect(page.locator(`[data-card-menu="${id}"]`)).toBeFocused();
  await page.keyboard.press("Enter");
  await page.locator('[data-move="scheduled"]').press("Enter");
  await expect(tile(page, id, "scheduled")).toHaveCount(1, { timeout: 30_000 });

  await capture("board-dragging", async (each) => {
    await each.goto("/board?column=scheduled");
    await expect(tile(each, id, "scheduled")).toBeVisible({ timeout: 60_000 });
    await pickUp(each, id);
    await expect(column(each, "ready")).toHaveAttribute("data-drop", "takes");
    await expect(column(each, "running")).toHaveAttribute("data-drop", "refuses");
  });
});

test("a sideways swipe over a column's cards scrolls the wide board, and a long column scrolls on its own", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const ids: string[] = [];
  for (let index = 0; index < 6; index++) {
    const created = await rpc(
      stack,
      "board/create",
      { title: `Smoke scroll ${tag} ${index}`, body: "", botId: null, goalMode: false },
      cookies,
      60_000,
    );
    if (!isRecord(created) || typeof created.id !== "string") throw new Error("No card.");
    made.push(created.id);
    ids.push(created.id);
    await rpc(stack, "board/move", { id: created.id, to: "ready" }, cookies, 60_000);
  }

  // Narrow enough that the columns scroll sideways, short enough that Up next scrolls on its own.
  await page.setViewportSize({ width: 1000, height: 600 });
  await page.goto("/board");
  for (const id of ids) await expect(tile(page, id, "ready")).toHaveCount(1, { timeout: 60_000 });
  const lanes = page.locator("#board");
  const list = page.locator('#board section[data-column="ready"] > ul');
  await lanes.evaluate((row) => (row.scrollLeft = 0));
  expect(await lanes.evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true);
  expect(await list.evaluate((ul) => ul.scrollHeight > ul.clientHeight)).toBe(true);

  const box = await list.boundingBox();
  if (!box) throw new Error("Up next is not on screen.");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => list.evaluate((ul) => ul.scrollTop)).toBeGreaterThan(0);
  expect(
    await lanes.evaluate((row) => row.scrollLeft),
    "a downward swipe stays in its column",
  ).toBe(0);
  await page.mouse.wheel(200, 0);
  await expect
    .poll(() => lanes.evaluate((row) => row.scrollLeft), {
      message: "a sideways swipe over a column moves the whole board",
    })
    .toBeGreaterThan(0);
});

test("the board shows its loading, error, offline and partial states, and a card it lacks says it is gone", async ({
  page: wide,
  capture,
}) => {
  await capture(
    "board-loading",
    async (page) => {
      await page.route(LIST, () => undefined);
      await page.goto("/board");
      await expect(busy(page)).toBeVisible();
    },
    { ignore: LIST },
  );
  await capture("board-error", async (page) => {
    await page.route(LIST, (route) => route.abort());
    await page.goto("/board");
    await expect(page.locator('main [role="alert"]')).toBeVisible({ timeout: 30_000 });
  });
  await capture("board-offline", async (page) => {
    await page.route(LIST, (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          json: { defined: false, code: "SERVICE_UNAVAILABLE", status: 503, message: "x" },
        }),
      }),
    );
    await page.goto("/board");
    await expect(page.locator('main [data-load="unreachable"] [role="alert"]')).toBeVisible({
      timeout: 30_000,
    });
  });
  await capture("board-partial", async (page) => {
    await page.route(/\/rpc\/bots\/list/, (route) => route.abort());
    await page.goto("/board");
    await expect(page.locator("#board-partial")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("#board [data-status]").first()).toBeVisible();
  });
  await capture("card-gone", async (page) => {
    await page.goto("/board/t_00000000");
    await expect(page.locator("#card-gone")).toBeVisible({ timeout: 60_000 });
  });

  // One board is down. The other two still have independent cards and links.
  const local = {
    id: "t_11223344",
    title: "Check the outline",
    status: "ready",
    botId: fixtures.ada,
    goalMode: false,
    priority: "normal",
    until: null,
    commentCount: 0,
    progress: null,
    summary: null,
    createdAt: null,
    startedAt: null,
    completedAt: null,
  };
  const remote = {
    ...local,
    id: "c~0123456789abcdef0123456789abcdef",
    title: "Publish the outline",
    botId: fixtures.bora,
  };
  // A run that gets no further says so, and which Bot looks at it.
  const quiet = {
    ...local,
    id: "t_55667788",
    status: "running",
    botId: fixtures.bora,
    startedAt: Date.now() - 45 * 60_000,
    quiet: { since: Date.now() - 40 * 60_000, botId: fixtures.ada },
  };
  await wide.setViewportSize({ width: 1440, height: 900 });
  await wide.route(LIST, (route) =>
    route.fulfill({
      json: {
        json: {
          offline: ["00000000-0000-4000-8000-000000000001"],
          columns: [
            { status: "ready", cards: [local, remote] },
            { status: "running", cards: [quiet] },
          ],
        },
      },
    }),
  );
  await wide.route(/\/rpc\/board\/card/, (route) =>
    route.fulfill({
      json: {
        json: {
          ...remote,
          body: "",
          handling: "handle",
          doneWhen: [],
          check: null,
          sends: 0,
          result: null,
          files: [],
          comments: [],
          history: [],
          links: [{ id: local.id, title: local.title, status: local.status, relation: "waitsOn" }],
        },
      },
    }),
  );
  await wide.goto("/board");
  await expect(wide.locator("#board-offline")).toBeVisible();
  await expect(tile(wide, quiet.id).locator("[data-card-note]")).toContainText(/4\d.*Ada/i);
  await expect(tile(wide, local.id)).toBeVisible();
  await tile(wide, remote.id).click();
  await expect(wide.locator("#card-title")).toHaveText(remote.title);
  expect(new URL(wide.url()).searchParams.get("card")).toBe(remote.id);
  await expect(wide.locator(`#card-panel a[href="/board/${remote.id}"]`)).toBeVisible();
  await expect(wide.locator("#card-links-waitsOn a")).toHaveAttribute(
    "href",
    new RegExp(`[?&]card=${local.id}(?:&|$)`),
  );
});

test("a Bot's tasks not done yet show in a line above its composer that opens to each task", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const title = `Smoke task line ${tag}`;
  const created = await rpc(
    stack,
    "board/create",
    { title, body: "Draft the launch note.", botId: null, goalMode: false },
    cookies,
    60_000,
  );
  if (!isRecord(created) || typeof created.id !== "string") throw new Error("No card.");
  const id = created.id;
  made.push(id);
  // Parked first, so Hermes's dispatcher does not finish it before the line is read.
  await rpc(stack, "board/move", { id, to: "scheduled" }, cookies, 60_000);
  await rpc(stack, "board/assign", { id, botId: fixtures.ada }, cookies, 60_000);

  await page.goto(`/bots/${fixtures.ada}`);
  const line = page.locator("[data-chat-tray]");
  await expect(line).toBeVisible({ timeout: 60_000 });
  const toggle = line.locator('[data-tray-part="tasks"]');
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const task = line.locator(`[data-task="${id}"]`);
  await expect(task).toContainText(title);
  await task.click();
  await expect(page).toHaveURL(new RegExp(`/board/${id}$`));
  await expect(standing(page)).toBeVisible({ timeout: 60_000 });

  // Done, it leaves the line.
  await rpc(stack, "board/move", { id, to: "done" }, cookies, 60_000);
  await page.goto(`/bots/${fixtures.ada}`);
  await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(`[data-chat-tray] [data-task="${id}"]`)).toHaveCount(0);
  if (await toggle.isVisible()) {
    await toggle.click();
    await expect(line.locator(`[data-task="${id}"]`)).toHaveCount(0);
  }
});
