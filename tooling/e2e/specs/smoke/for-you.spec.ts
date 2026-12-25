import { randomBytes } from "node:crypto";

import type { Page } from "@playwright/test";

import { rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The phone's frame on the development Hermes with the fake model: the menu a tab page opens from
// its bar's start, and the floating tab bar: For you (/waiting)
// with what waits for the person or the Bots looking back happy, the Work tab with its switch
// between the board and the routines, and Give a task from the round button beside the tabs. A
// task given Now lands on the board for the Bot picked; one given Every day becomes that Bot's
// routine. Elements are found by id, name, href and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 180_000 });

const tag = randomBytes(3).toString("hex");
const cards: string[] = [];
const routines: { botId: string; routineId: string }[] = [];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

async function openGive(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("[data-give-task]").click();
  const sheet = page.locator("dialog[open]");
  await expect(sheet.locator('textarea[name="task"]')).toBeVisible();
  return sheet;
}

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  for (const id of cards)
    await rpc(stack, "board/move", { id, to: "archived" }, cookies).catch(() => undefined);
  for (const routine of routines)
    await rpc(stack, "routines/remove", routine, cookies).catch(() => undefined);
});

test("the tab bar opens For you, with what waits or the Bots at ease, and Work with its switch", async ({
  page,
  capture,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const forYou = page.locator('#tab-bar a[href="/waiting"]');
  await forYou.click();
  await expect(page).toHaveURL(/\/waiting$/);
  await expect(forYou).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#for-you")).toHaveAttribute("aria-busy", "false", { timeout: 60_000 });

  if (await page.locator("#for-you-empty").isVisible()) {
    unreached(info, "for-you-list", "nothing waits for the owner on this development Hermes");
    unreached(info, "for-you-open", "nothing waits for the owner on this development Hermes");
    await capture("for-you-empty", async (each) => {
      await each.goto("/waiting");
      await expect(each.locator("#for-you-empty")).toBeVisible({ timeout: 60_000 });
    });
  } else {
    unreached(info, "for-you-empty", "something waits for the owner on this development Hermes");
    await capture("for-you-list", async (each) => {
      await each.goto("/waiting");
      await expect(each.locator("#for-you [data-waits]").first()).toBeVisible({ timeout: 60_000 });
    });
    // On a phone an item opens as a page of its own, named in the address, with Back in place of
    // the menu and no tab bar; Back returns to the list.
    const first = page.locator("#for-you [data-waits] a").first();
    const opened = (await first.getAttribute("href")) ?? "";
    await first.click();
    await expect(page).toHaveURL(/\/waiting\?open=/);
    await expect(page.locator("#for-you")).toHaveCount(0);
    await expect(page.locator("#tab-bar")).toHaveCount(0);
    await capture("for-you-open", async (each) => {
      await each.goto(opened);
      await expect(each.locator("header [data-back]")).toBeVisible({ timeout: 60_000 });
    });
    await page.locator("header [data-back]").click();
    await expect(page.locator("#for-you")).toBeVisible();
  }
  unreached(
    info,
    "for-you-budget",
    "the company budget's warning share needs real spend near a company limit, and a company stop would halt every Bot of the shared development Hermes",
  );

  // Work holds the board, the routines and the files; its switch moves between them in place.
  const work = page.locator('#tab-bar a[href="/board"]');
  await work.click();
  await expect(page).toHaveURL(/\/board$/);
  await page.locator('[data-work-switch] a[href="/routines"]').click();
  await expect(page).toHaveURL(/\/routines$/);
  await expect(page.locator('[data-work-switch] a[href="/routines"]')).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(work).toHaveAttribute("aria-current", "page");
});

test("a refused key and a lost sign-in are one card each, and what failed is offered once it works", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const at = Date.now();
  const waits = { botId: fixtures.ada, routineId: "brief", name: "Morning brief" };
  const repair = (over: object) => ({
    botId: fixtures.ada,
    covered: false,
    since: at,
    askedAt: at,
    fixed: false,
    routines: [waits],
    cards: 0,
    ...over,
  });
  const lost = {
    id: "connection:smoke",
    kind: "connection",
    cause: "signIn",
    name: "gmail",
    service: null,
  };
  // A development Hermes has no account that runs out, so the server's list is answered here.
  let fixed = false;
  const answer = (each: Page) =>
    each.route(/\/rpc\/repairs\/list/, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          json: fixed
            ? [repair({ ...lost, fixed })]
            : [
                repair({
                  id: "account:smoke",
                  kind: "account",
                  cause: "key",
                  name: "OpenRouter",
                  service: "openrouter",
                }),
                repair(lost),
                repair({
                  ...lost,
                  id: "app:smoke:googlecalendar",
                  kind: "app",
                  name: "Google Calendar",
                  app: { slug: "googlecalendar", accountId: "c1" },
                }),
                repair({
                  id: "ending:smoke:nous",
                  kind: "account",
                  cause: "ending",
                  name: "Nous Portal",
                  service: "nous",
                  endsAt: at + 3 * 86_400_000,
                  routines: [],
                }),
              ],
        }),
      }),
    );
  const open = async (each: Page) => {
    await answer(each);
    await each.goto("/waiting");
    await expect(each.locator("#for-you-repairs [data-repair]").first()).toBeVisible({
      timeout: 60_000,
    });
  };
  await open(page);
  const key = page.locator('[data-repair="key"]');
  await expect(key).toContainText("OpenRouter");
  await expect(key).toContainText("Morning brief");
  await expect(key.locator('[data-action="fix"]')).toHaveAttribute(
    "href",
    "/settings/models?service=openrouter",
  );
  for (const name of ["Gmail", "Google Calendar"]) {
    const signIn = page.locator('[data-repair="signIn"]', { hasText: name });
    await expect(signIn).toHaveCount(1);
    await expect(signIn.locator('button[data-action="fix"]')).toBeEnabled();
  }
  const ending = page.locator('[data-repair="ending"]');
  await expect(ending.locator('[data-action="fix"]')).toHaveAttribute(
    "href",
    "/settings/models?service=nous",
  );
  await expect(ending.locator('[data-action="check-again"]')).toHaveCount(0);
  await expect(page.locator("#for-you-empty")).toHaveCount(0);
  await capture("for-you-repairs", open);

  fixed = true;
  await page.reload();
  const works = page.locator('[data-repair="fixed"]');
  await expect(works.locator('[data-action="run-now"]')).toHaveCount(1, { timeout: 60_000 });
  await expect(works.locator('[data-action="leave"]')).toBeEnabled();
});

test("the menu at a tab page's start opens every page the rail has, and closes on the way", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const open = page.locator("header [data-menu-open]");
  await open.click();
  const menu = page.locator("dialog[open]:has([data-rail])");
  await expect(menu).toBeVisible();
  await expect(open).toHaveAttribute("aria-expanded", "true");
  await expect(menu.locator('[data-rail-link="/company/policy"]')).toHaveCount(0);
  await menu.locator('[data-menu="rail-more"]').click();
  await expect(menu.locator('[data-rail-more="/company/policy"]')).toBeVisible();
  await menu.locator('[data-menu="rail-more"]').click();
  await expect(menu.locator('[data-rail-more="/company/policy"]')).toHaveCount(0);
  await expect(menu).toBeVisible();
  await capture("menu", async (each) => {
    await each.goto("/");
    await each.locator("header [data-menu-open]").click();
    await expect(each.locator("dialog[open] [data-rail]")).toBeVisible();
  });
  const panel = page.locator("[data-account-card]");
  await menu.locator('[data-menu="company-switcher"]').click();
  await expect(panel.locator('a[href="/settings/profile"]')).toBeVisible();
  await expect(panel.locator('a[href="/settings/security"]')).toBeVisible();
  await panel.locator('[data-name="language"]').click();
  await expect(page.locator('[role="option"][data-value="tr"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(menu).toBeVisible();
  await capture("workspace-account", async (each) => {
    await each.goto("/");
    if ((each.viewportSize()?.width ?? 0) < 900)
      await each.locator("header [data-menu-open]").click();
    await each.locator('[data-menu="company-switcher"]').click();
    await expect(each.locator("[data-account-card]")).toBeVisible();
  });
  await menu.locator('a[href="/settings"]').click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(menu).toHaveCount(0);
  await page.locator('main a[href="/settings/profile"]').click();
  await page.locator("#edit-menu").click();
  await expect(page.locator("[data-menu-editor]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-menu-editor]")).toHaveCount(0);
  await capture("menu-editor", async (each) => {
    await each.goto("/settings/profile");
    await each.locator("#edit-menu").click();
    await expect(each.locator("[data-menu-editor]")).toBeVisible();
  });

  // Esc closes it where it stands.
  await page.goto("/company");
  await page.locator("header [data-menu-open]").click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page).toHaveURL(/\/company$/);
});

test("Give a task needs words, then hands the task to the Bot picked, now or every day", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const sheet = await openGive(page);
  // A task needs words; the form says so instead of sending it.
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet.locator('textarea[name="task"]')).toHaveAttribute("aria-invalid", "true");
  await capture("give-task", async (each) => {
    await each.goto("/");
    await each.locator("[data-give-task]").click();
    await expect(each.locator("dialog[open]").locator('textarea[name="task"]')).toBeVisible();
  });

  // Now: a task on the board for bora, titled by the first line, the rest its body.
  const title = `Smoke give ${tag}`;
  await sheet.locator('textarea[name="task"]').fill(`${title}\nWrite two lines for the post.`);
  // A file given with it lands in the working folder's attachments, and the task names its path.
  const attachment = `smoke-${tag}.txt`;
  await sheet.locator('input[type="file"]').setInputFiles({
    name: attachment,
    mimeType: "text/plain",
    buffer: Buffer.from("Blue cover."),
  });
  await expect(sheet.locator(`[data-give-file="${attachment}"]`)).toBeVisible();
  await sheet.locator(`[data-give-who="${fixtures.bora}"]`).click();
  await sheet.locator('label:has(> input[type="radio"][value="prepare"])').click();
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet.locator('[data-give-sent="card"]')).toBeVisible({ timeout: 60_000 });
  await sheet.locator('a[href^="/board/"]').click();
  await expect(page).toHaveURL(/\/board\/[\w-]+$/);
  await expect(page.locator("dialog[open]")).toBeHidden();
  const cardId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  cards.push(cardId);
  const card = await rpc(stack, "board/card", { id: cardId }, cookies, 60_000);
  if (!isRecord(card)) throw new Error("No card.");
  expect(card.title).toBe(title);
  expect(card.body).toBe(
    `Write two lines for the post.\n\nAttached file in the working folder: attachments/${attachment}`,
  );
  expect(card.botId).toBe(fixtures.bora);
  expect(card.handling).toBe("prepare");
  await expect(page.locator('#card-handling [data-handling="prepare"]')).toBeVisible();

  // Every day: a routine of ada's, which the sheet links to.
  const again = await openGive(page);
  await again.locator('textarea[name="task"]').fill(`Smoke daily ${tag}: list what is new.`);
  await again.locator(`[data-give-who="${fixtures.ada}"]`).click();
  // Repeat starts at every day.
  await again.locator('label:has(> input[type="radio"][value="repeat"])').click();
  await expect(again.locator('input[type="radio"][value="daily"]')).toBeChecked();
  // The time it runs shows and is the person's to set before it is sent; the language decides
  // whether the clock has twelve hours and a half of the day.
  const at = again.locator("[data-give-at]");
  const pick = async (part: string, value: string) => {
    await at.locator(`[data-name="at-${part}"]`).click();
    await page.locator(`[role="option"][data-value="${value}"]`).click();
  };
  await pick("hour", "08");
  await pick("minute", "30");
  if ((await at.locator('[data-name="at-half"]').count()) > 0) await pick("half", "am");
  await expect(at.locator('[data-name="at-hour"]')).toHaveAttribute("data-value", "08");
  await again.locator('button[type="submit"]').click();
  await expect(again.locator('[data-give-sent="routine"]')).toBeVisible({ timeout: 60_000 });
  const link = again.locator(`a[href^="/bots/${fixtures.ada}/routines/"]`);
  const href = (await link.getAttribute("href")) ?? "";
  const routineId = href.split("/").at(-1) ?? "";
  routines.push({ botId: fixtures.ada, routineId });
  const list = await rpc(stack, "routines/list", { botId: fixtures.ada }, cookies, 60_000);
  if (!isRecord(list) || !Array.isArray(list.routines)) throw new Error("No routines.");
  const made = list.routines.find((routine) => isRecord(routine) && routine.id === routineId);
  if (!isRecord(made)) throw new Error("The routine is not listed.");
  expect(made.schedule, "it runs every day at the time picked").toMatchObject({
    kind: "time",
    hour: 8,
    minute: 30,
    days: [0, 1, 2, 3, 4, 5, 6],
  });
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}/routines/${routineId}$`));
});
