import type { Locator, Page } from "@playwright/test";

import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import { resetAppearance, rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { settleChat } from "../../src/chat.ts";
import { choose } from "../../src/controls.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The app frame from 900 px: the sidebar beside the routed pane, its selection,
// the document title, walking the Bots by keyboard, sections and crossing 900 px.
// Signed in as the run's owner on the development Hermes (main Bot, ada, bora).

const WIDE = { width: 1280, height: 800 };
/** The desktop boards' window, wide enough for the list, a chat and a widened side panel. */
const DESK = { width: 1600, height: 900 };
const PHONE = { width: 390, height: 844 };

const sidebar = (page: Page) => page.locator("aside#chat-list");
const sideLink = (page: Page, bot: string) => sidebar(page).locator(`a[data-roster-link="${bot}"]`);
const action = (page: Page, name: string) =>
  page.locator(`[role="menuitem"][data-action="${name}"]`);
const block = (page: Page, id: string) => sidebar(page).locator(`li[data-block="${id}"]`);
/** The blocks of the list in the order shown: section ids, and ":loose" for the Bots on no section. */
const blockOrder = (page: Page) =>
  sidebar(page)
    .locator("li[data-block]")
    .evaluateAll((items) => items.map((item) => item.getAttribute("data-block")));

/** Resolves once the person's appearance was saved in their account. */
const saved = (page: Page) =>
  page.waitForResponse(
    (response) => response.url().includes("/rpc/settings/setAppearance") && response.ok(),
  );

/** Carries what is under `from` to `to` with the mouse, in small steps, as a hand does. */
async function dragTo(page: Page, from: Locator, to: { x: number; y: number }): Promise<void> {
  const box = await from.boundingBox();
  if (!box) throw new Error("Nothing to drag on screen.");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 10, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 16 });
  await page.mouse.up();
}

/** Gives the owner a menu through the API; null is the standard one. */
async function setMenu(
  stack: Parameters<typeof rpc>[0],
  cookies: Parameters<typeof rpc>[3],
  layout: { title: string | null; items: string[] }[] | null,
): Promise<void> {
  const menu = await rpc(stack, "settings/menu", undefined, cookies);
  if (typeof menu !== "object" || menu === null || !("revision" in menu))
    throw new Error("The menu came without its revision.");
  await rpc(stack, "settings/setMenu", { revision: menu.revision, layout }, cookies);
}

async function openWide(page: Page, path = "/", size = WIDE): Promise<void> {
  await page.setViewportSize(size);
  await page.goto(path);
  await expect(sideLink(page, fixtures.ada)).toBeVisible({ timeout: 60_000 });
}

// The home at every width, with the sidebar from 900 px, is captured by roster.spec.ts.
test("from 900 px the roster sits beside the pane, where the home gives the main Bot work", async ({
  page,
}) => {
  await openWide(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.locator("main #composer")).toBeVisible();
  const bots = await sidebar(page).locator("a[data-roster-link]").count();
  await page.setViewportSize(PHONE);
  await expect(sidebar(page)).toHaveCount(0);
  await expect(page.locator("a[data-roster-link]").filter({ visible: true })).toHaveCount(bots);
});

test("a Bot's page is selected in the sidebar, named in the title, and Alt+arrows walk the Bots", async ({
  page,
}) => {
  await openWide(page, `/bots/${fixtures.ada}`);
  await expect(sideLink(page, fixtures.ada)).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveTitle("ada · Novogent");

  // The roster orders by latest news, and news from any Bot (a routine's result, a late reply) can
  // move one between reading the sidebar and pressing the key. Each walk therefore repeats from
  // wherever it stands until the key lands on the sidebar's neighbour, or stays put at an end.
  const order = () =>
    sidebar(page)
      .locator("a[data-roster-link]")
      .evaluateAll((links) => links.map((link) => link.getAttribute("data-roster-link") ?? ""));
  const walk = (step: 1 | -1) =>
    expect(async () => {
      const from = new URL(page.url()).pathname.split("/").at(-1) ?? "";
      const bots = await order();
      const to = bots[bots.indexOf(from) + step] ?? from;
      await page.locator("body").press(step > 0 ? "Alt+ArrowDown" : "Alt+ArrowUp");
      await expect(page).toHaveURL(new RegExp(`/bots/${to}$`), { timeout: 2_000 });
      await expect(sideLink(page, to)).toHaveAttribute("aria-current", "page", { timeout: 2_000 });
    }).toPass({ timeout: 20_000 });
  const first = (await order()).at(-1) === fixtures.ada ? -1 : 1;
  await walk(first);
  await walk(first === 1 ? -1 : 1);
});

test("an address Novogent does not have says so and leads home", async ({ page }) => {
  await page.setViewportSize(WIDE);
  await page.goto("/no-such-page");
  await expect(page.locator("main h1")).toHaveCount(1, { timeout: 60_000 });
  await page.locator('main a[href="/"]').click();
  await expect(page).toHaveURL(/\/$/);
});

test("the first Bot opened from the home keeps the list on screen while its chat loads", async ({
  page,
}) => {
  await openWide(page);
  // The address moves to the Bot before the chat's code has loaded; the frame follows the page on
  // screen, so the list stays through that wait instead of stepping away and fading back in.
  await sidebar(page).evaluate((aside) => {
    new MutationObserver(() => {
      if (aside.hasAttribute("data-away")) aside.setAttribute("data-was-away", "");
    }).observe(aside, { attributes: true, attributeFilter: ["data-away"] });
  });
  await sideLink(page, fixtures.bora).click();
  await expect(sideLink(page, fixtures.bora)).toHaveAttribute("aria-current", "page");
  await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
  await expect(sidebar(page)).not.toHaveAttribute("data-was-away");
});

test("news from another Bot counts in the title while the tab is in the background", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  await openWide(page, `/bots/${fixtures.ada}`);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await rpc(
    stack,
    "bots/send",
    { botId: fixtures.bora, text: "smoke: a note for the title" },
    cookies,
  );
  await expect(page).toHaveTitle(/^\(\d+\) ada · Novogent$/, { timeout: 60_000 });
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page).toHaveTitle("ada · Novogent");
  // Looking at bora reads its news.
  await sideLink(page, fixtures.bora).click();
  await expect(sideLink(page, fixtures.bora).locator(".sr-only")).toHaveCount(0);
});

test("sections are made, filled, folded, renamed and deleted with an undo", async ({
  page,
  capture,
}, info) => {
  const name = `Smoke ${Date.now().toString(36)}`;
  await openWide(page);

  // A new section from "+", named in place.
  await sidebar(page).locator('[data-menu="new"]').click();
  await action(page, "new-section").click();
  const field = sidebar(page).locator("form[data-section-name] input");
  await expect(field).toBeFocused();
  await field.fill(name);
  await field.press("Enter");
  const head = sidebar(page).locator("[data-section]").filter({ hasText: name });
  await expect(head).toBeVisible({ timeout: 30_000 });
  const sectionId = await head.getAttribute("data-section");
  expect(sectionId).toBeTruthy();

  try {
    // Ada goes in through her row's menu, opened with a right click.
    await sideLink(page, fixtures.ada).click({ button: "right" });
    await action(page, "move").click();
    await action(page, `file:${sectionId}`).click();
    const member = block(page, sectionId ?? "")
      .locator("a[data-roster-link]")
      .first();
    await expect(member).toHaveAttribute("data-roster-link", fixtures.ada, { timeout: 30_000 });

    await capture("shell-sections", async (each) => {
      await each.goto("/");
      await expect(
        each.locator(`[data-section="${sectionId}"]`).filter({ visible: true }),
      ).toBeVisible({ timeout: 60_000 });
    });

    // Folding hides ada; unfolding shows her again. The fold is kept with the person.
    const fold = head.locator("h3 button");
    await expect(fold).toHaveAttribute("aria-expanded", "true");
    const folded = saved(page);
    await fold.click();
    await expect(fold).toHaveAttribute("aria-expanded", "false");
    await expect(sideLink(page, fixtures.ada)).toHaveCount(0);
    await folded;
    await page.reload();
    await expect(sidebar(page).locator(`[data-section="${sectionId}"]`)).toBeVisible({
      timeout: 60_000,
    });
    await expect(sideLink(page, fixtures.ada)).toHaveCount(0);
    await sidebar(page).locator(`[data-section="${sectionId}"] h3 button`).click();
    await expect(sideLink(page, fixtures.ada)).toBeVisible();

    // Renamed from its own menu, by keyboard.
    const renamed = `${name} 2`;
    const section = sidebar(page).locator(`[data-section="${sectionId}"]`);
    await section.locator("[data-section-menu]").focus();
    await page.keyboard.press("Enter");
    await action(page, "rename").click();
    await expect(field).toBeFocused();
    await field.fill(renamed);
    await field.press("Enter");
    await expect(section).toContainText(renamed, { timeout: 30_000 });

    // Deleted without a question; the toast's undo puts it back with ada in it.
    await section.locator("[data-section-menu]").click();
    await action(page, "delete-section").click();
    await expect(section).toHaveCount(0, { timeout: 30_000 });
    await page.locator("[data-sonner-toast] button[data-button]").click();
    await expect(section).toBeVisible({ timeout: 30_000 });
    await expect(member).toHaveAttribute("data-roster-link", fixtures.ada, { timeout: 30_000 });
  } finally {
    // Leave the development Hermes as it was: no section, nobody filed.
    const left = sidebar(page).locator(`[data-section="${sectionId}"]`);
    if (await left.count()) {
      await left.locator("[data-section-menu]").click();
      await action(page, "delete-section").click();
      await expect(left).toHaveCount(0, { timeout: 30_000 });
    }
  }
  unreached(
    info,
    "sections-unavailable",
    "the development Hermes takes profile writes; a Hermes that refuses profiles.configure is not available to the stack",
  );
});

test("a person orders the sections around the Bots on no section, drags Bots into them and sizes the list", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const name = `Order ${Date.now().toString(36)}`;
  await openWide(page);
  // The development Hermes may hold sections of its own; ada starts on none and goes back after.
  const home = await sideLink(page, fixtures.ada)
    .locator("xpath=ancestor::li[@data-block][1]")
    .getAttribute("data-block");
  if (home && home !== ":loose")
    await rpc(stack, "roster/sections/file", { botIds: [fixtures.ada], sectionId: null }, cookies);
  let sectionId: string | null = null;
  try {
    // A new section comes last; the Bots on no section have no header while they come first.
    await expect(
      block(page, ":loose").locator(`a[data-roster-link="${fixtures.ada}"]`),
    ).toBeVisible({
      timeout: 30_000,
    });
    await sidebar(page).locator('[data-menu="new"]').click();
    await action(page, "new-section").click();
    const field = sidebar(page).locator("form[data-section-name] input");
    await field.fill(name);
    await field.press("Enter");
    const head = sidebar(page).locator("[data-section]").filter({ hasText: name });
    await expect(head).toBeVisible({ timeout: 30_000 });
    sectionId = await head.getAttribute("data-section");
    if (!sectionId) throw new Error("The new section has no id.");
    const id = sectionId;
    await expect.poll(async () => (await blockOrder(page)).at(-1)).toBe(id);
    expect((await blockOrder(page))[0]).toBe(":loose");
    await expect(sidebar(page).locator('[data-section=":loose"]')).toHaveCount(0);

    // Its menu moves it up, place by place, to the top; the Bots on no section then sit under
    // their own header, and the order holds after a reload.
    for (let places = (await blockOrder(page)).length; places > 1; places -= 1) {
      if ((await blockOrder(page))[0] === id) break;
      const before = await blockOrder(page);
      const moved = saved(page);
      await head.locator("[data-section-menu]").click();
      await action(page, "move-up").click();
      await expect.poll(() => blockOrder(page)).not.toEqual(before);
      await moved;
    }
    expect((await blockOrder(page))[0]).toBe(id);
    const loose = sidebar(page).locator('[data-section=":loose"]');
    await expect(loose).toBeVisible();
    await page.reload();
    await expect(sideLink(page, fixtures.ada)).toBeVisible({ timeout: 60_000 });
    await expect.poll(async () => (await blockOrder(page))[0]).toBe(id);
    await expect(loose).toBeVisible();

    // Dragged by their header, the Bots on no section go back to the top.
    const top = await block(page, id).boundingBox();
    if (!top) throw new Error("The section is not on screen.");
    const back = saved(page);
    await dragTo(page, loose.locator("h3 button"), { x: top.x + top.width / 2, y: top.y + 4 });
    await expect.poll(async () => (await blockOrder(page)).slice(0, 2)).toEqual([":loose", id]);
    await back;
    await expect(loose, "first again, they need no header").toHaveCount(0);

    // The development Hermes may hold many Bots, which push the section under the list's end, so
    // the window grows until the whole list is on screen.
    const hidden = await sidebar(page).evaluate((aside) => {
      const list = [...aside.querySelectorAll("*")].find(
        (each) =>
          getComputedStyle(each).overflowY === "auto" && each.scrollHeight > each.clientHeight,
      );
      return list ? list.scrollHeight - list.clientHeight : 0;
    });
    if (hidden > 0) await page.setViewportSize({ ...WIDE, height: WIDE.height + hidden + 48 });

    // Dragged by its header to the top, the section goes above the Bots on no section, however
    // much taller they are, and they take their header again.
    const first = await block(page, ":loose").boundingBox();
    if (!first) throw new Error("The Bots on no section are not on screen.");
    const above = saved(page);
    await dragTo(page, head.locator("h3 button"), { x: first.x + first.width / 2, y: first.y + 4 });
    await expect.poll(async () => (await blockOrder(page)).slice(0, 2)).toEqual([id, ":loose"]);
    await above;
    await expect(loose).toBeVisible();

    // A Bot dragged onto the section is filed there, and letting go opens nothing.
    const target = await block(page, id).boundingBox();
    if (!target) throw new Error("The section is not on screen.");
    await dragTo(page, sideLink(page, fixtures.ada), {
      x: target.x + target.width / 2,
      y: target.y + target.height / 2,
    });
    // While the row settles the drag library keeps a hidden copy beside it; it must not stay.
    await expect(block(page, id).locator(`a[data-roster-link="${fixtures.ada}"]`)).toHaveCount(1, {
      timeout: 30_000,
    });
    await expect(page).not.toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));

    // The list's edge sets its width by keyboard, kept with the person; a double-click resets it.
    const edge = sidebar(page).locator('[data-resizer="chat-list"]');
    await expect(edge).toHaveAttribute("aria-valuenow", "340");
    const wider = saved(page);
    await edge.focus();
    for (let step = 0; step < 4; step += 1) await page.keyboard.press("ArrowRight");
    await wider;
    await expect(edge).toHaveAttribute("aria-valuenow", "404");
    await page.reload();
    await expect(sideLink(page, fixtures.ada)).toBeVisible({ timeout: 60_000 });
    await expect
      .poll(async () => Math.round((await sidebar(page).boundingBox())?.width ?? 0))
      .toBe(404);
    await edge.dblclick();
    await expect(edge).toHaveAttribute("aria-valuenow", "340");
  } finally {
    // Leave the development Hermes and the owner as they were.
    if (sectionId)
      await rpc(stack, "roster/sections/remove", { id: sectionId }, cookies).catch(() => undefined);
    if (home && home !== ":loose")
      await rpc(
        stack,
        "roster/sections/file",
        { botIds: [fixtures.ada], sectionId: home },
        cookies,
      );
    await page.goto("about:blank");
    await resetAppearance(stack, cookies);
  }
});

test("the chat's side panel sizes at its start edge, keeps its width with the person and closes when dragged shut", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  try {
    await openWide(page, `/bots/${fixtures.ada}`, DESK);
    const tool = page.locator('[data-tool="panel"]');
    await tool.click();
    const panel = page.locator("aside[data-chat-panel]");
    const edge = panel.locator('[role="separator"][data-resizer]');
    const width = async () => Math.round((await panel.boundingBox())?.width ?? 0);
    await expect(edge).toHaveAttribute("aria-valuenow", "440");

    // The panel sits at the window's end, so the left arrow widens it.
    const wider = saved(page);
    await edge.focus();
    for (let step = 0; step < 2; step += 1) await page.keyboard.press("ArrowLeft");
    await wider;
    await expect(edge).toHaveAttribute("aria-valuenow", "472");
    await page.reload();
    await expect(panel).toBeVisible({ timeout: 60_000 });
    await expect.poll(width).toBe(472);

    // Dragged nearly shut it folds away and closes as the pointer lets go, keeping its width.
    const box = await edge.boundingBox();
    if (!box) throw new Error("The panel's edge is not on screen.");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(DESK.width - 40, box.y + box.height / 2, { steps: 12 });
    await page.mouse.up();
    await expect(panel).toHaveCount(0);
    await tool.click();
    await expect.poll(width).toBe(472);

    // End widens it only as far as it shows, leaving the thread its room, and keeps that width.
    const widest = saved(page);
    await edge.focus();
    await page.keyboard.press("End");
    await widest;
    const shown = await width();
    expect(shown).toBeGreaterThan(472);
    expect(shown).toBeLessThan(1200);
    await expect(edge).toHaveAttribute("aria-valuenow", String(shown));

    const usual = saved(page);
    await edge.dblclick();
    await usual;
    await expect(edge).toHaveAttribute("aria-valuenow", "440");
  } finally {
    await page.goto("about:blank");
    await resetAppearance(stack, cookies);
  }
});

test("the wide frame: the rail opens pages, Ctrl+B folds the list to faces, Waiting keeps the Bots that wait", async ({
  page,
}) => {
  await openWide(page, `/bots/${fixtures.ada}`);
  const rail = page.locator("nav[data-rail]");
  await expect(rail).toBeVisible();
  await rail.locator('a[data-rail-link="/routines"]').click();
  await expect(page).toHaveURL(/\/routines$/);
  await expect(rail.locator('a[data-rail-link="/routines"]')).toHaveAttribute(
    "aria-current",
    "page",
  );
  // Chats goes back to the chat open last.
  await rail.locator('a[data-rail-link="chats"]').click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));

  // The workspace at the head of the rail opens the account controls.
  const workspace = rail.locator('[data-menu="company-switcher"]');
  const card = page.locator("[data-account-card]");
  await workspace.press("Enter");
  await expect(card.locator('a[href="/settings"]')).toBeVisible();
  await expect(card.locator('[data-action="sign-out"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(workspace).toBeFocused();

  // Over More the rail says that the connection is gone, and nothing once it is back.
  const connection = rail.locator("[data-connection]");
  await expect(connection).toHaveCount(0);
  await page.context().setOffline(true);
  await expect(connection).toBeVisible({ timeout: 30_000 });
  await page.context().setOffline(false);
  await expect(connection).toHaveCount(0, { timeout: 30_000 });

  // Folded, the list keeps each Bot's face, links included; the fold is kept with the person.
  const folded = saved(page);
  await page.locator("body").press("Control+b");
  await expect(sidebar(page)).toHaveAttribute("data-folded", "");
  await folded;
  await expect(sidebar(page).locator(`a[href="/bots/${fixtures.bora}"]`)).toBeVisible();
  await page.reload();
  await expect(sidebar(page)).toHaveAttribute("data-folded", "", { timeout: 60_000 });
  await page.locator("body").press("Control+b");
  await expect(sidebar(page)).not.toHaveAttribute("data-folded", "");
  await expect(sideLink(page, fixtures.ada)).toBeVisible();

  // Waiting keeps only the Bots waiting for the person, none while they rest; All brings them back.
  await sidebar(page).locator('[data-filter="waiting"]').click();
  await expect(sideLink(page, fixtures.ada)).toHaveCount(0);
  await sidebar(page).locator('[data-filter="all"]').click();
  await expect(sideLink(page, fixtures.bora)).toBeVisible();

  // Add a group and move a hidden page into it with the keyboard. Another tab follows the save.
  const more = rail.locator('[data-menu="rail-more"]');
  const policy = rail.locator('a[data-rail-link="/company/policy"]');
  await page.setViewportSize({ width: WIDE.width, height: 1200 });
  const settings = rail.locator('a[href="/settings"]');
  const edit = async () => {
    await settings.click();
    await page.locator('main a[href="/settings/profile"]').click();
    await page.locator("#edit-menu").click();
  };
  await expect(more).toBeVisible();
  await expect(policy).toHaveCount(0);
  const other = await page.context().newPage();
  await other.setViewportSize({ width: WIDE.width, height: 1200 });
  await other.goto("/");
  await expect(other.locator('[data-rail-link="/routines"]')).toBeVisible({ timeout: 60_000 });
  await edit();
  await page.locator('[data-action="menu-add-group"]').click();
  const group = page.locator('[data-menu-group="1"] input[type="text"]');
  await expect(group).toBeFocused();
  await group.fill("Research");
  const item = page.locator('[data-menu-item="policy"]');
  await item.locator('[data-action="menu-show"]').press("Enter");
  await expect(item.locator('[data-action="menu-hide"]')).toBeFocused();
  await item.locator('[data-action="menu-options"]').press("Enter");
  await action(page, "menu-to-1").press("Enter");
  await expect(item.locator('[data-action="menu-options"]')).toBeFocused();
  await expect(page.locator('[data-menu-group="1"] [data-menu-item="policy"]')).toBeVisible();
  await page.locator('[data-action="menu-save"]').click();
  await expect(policy).toBeVisible();
  await expect(other.locator("nav[data-rail]")).toContainText("Research");
  await other.close();
  await page.reload();
  await expect(policy).toBeVisible({ timeout: 60_000 });
  // The shorter window moves pins to More and keeps the workspace and Settings in view.
  await page.setViewportSize({ width: WIDE.width, height: 450 });
  await expect(more).toBeVisible();
  await expect(policy).toHaveCount(0);
  await expect(workspace).toBeInViewport({ ratio: 1 });
  await expect(settings).toBeInViewport({ ratio: 1 });
  await more.click();
  await page.locator('[data-rail-more="/company/policy"]').click();
  await expect(page).toHaveURL(/\/company\/policy$/);
  // The list stays open on the page, in view; closed, More marks the place.
  const inMore = rail.locator('[data-rail-more="/company/policy"]');
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect(inMore).toHaveAttribute("aria-current", "page");
  await expect(inMore).toBeInViewport({ ratio: 1 });
  await expect(settings).toBeInViewport({ ratio: 1 });
  await more.press("Enter");
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(inMore).toHaveCount(0);

  await page.setViewportSize({ width: WIDE.width, height: 1200 });
  await edit();
  await page.locator('[data-action="menu-undo"]').click();
  await expect(policy).toHaveCount(0);
  await expect(rail).not.toContainText("Research");

  // In a short window the wheel reaches Settings at the foot and the workspace at the top.
  await page.setViewportSize({ width: WIDE.width, height: 220 });
  await expect(rail.locator('[data-rail-link="chats"]')).toHaveCount(1);
  await expect(rail.locator("[data-rail-item]")).toHaveCount(0);
  await expect(settings).not.toBeInViewport({ ratio: 1 });
  await workspace.hover();
  await page.mouse.wheel(0, 600);
  await expect(settings).toBeInViewport({ ratio: 1 });
  await page.mouse.wheel(0, -600);
  await expect(workspace).toBeInViewport({ ratio: 1 });
  await workspace.click();
  await expect(card.locator('[data-action="sign-out"]')).toBeVisible();
  await page.keyboard.press("Escape");
});

test("pages and groups are dragged on the rail, out of More and into it, and in the menu's editor", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  await setMenu(stack, cookies, [
    { title: null, items: ["waiting", "board", "routines"] },
    { title: "Research", items: ["files", "goals"] },
    { title: "Money", items: ["budget"] },
  ]);
  await openWide(page, `/bots/${fixtures.ada}`, { width: WIDE.width, height: 1200 });
  const rail = page.locator("nav[data-rail]");
  const railItem = (id: string) => rail.locator(`[data-rail-item="${id}"]`);
  const more = rail.locator('[data-menu="rail-more"]');
  const onRail = () =>
    rail
      .locator("[data-rail-item], [data-rail-group]")
      .evaluateAll((rows) =>
        rows.map((row) => row.getAttribute("data-rail-item") ?? `# ${row.textContent}`),
      );
  /** The upper or lower quarter of what is under `at`, before or after which a drop lands. */
  const edge = async (at: Locator, side: "before" | "after") => {
    const box = await at.boundingBox();
    if (!box) throw new Error("Nothing to drop on.");
    return { x: box.x + box.width / 2, y: box.y + box.height * (side === "before" ? 0.25 : 0.75) };
  };
  const kept = () =>
    page.waitForResponse((response) => response.url().includes("/rpc/settings/setMenu"));

  // Within a group, then into another. The row's link does not open on the drop.
  let done = kept();
  await dragTo(page, railItem("waiting"), await edge(railItem("routines"), "after"));
  expect((await done).ok()).toBe(true);
  await expect
    .poll(onRail)
    .toEqual(["board", "routines", "waiting", "# Research", "files", "goals", "# Money", "budget"]);
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));
  done = kept();
  await dragTo(page, railItem("board"), await edge(railItem("goals"), "before"));
  await done;
  await expect
    .poll(onRail)
    .toEqual(["routines", "waiting", "# Research", "files", "board", "goals", "# Money", "budget"]);

  // More opens without moving a pin. Out of its list onto the rail, and back onto More's row.
  const pinned = await railItem("budget").boundingBox();
  await more.click();
  await expect(page.locator("[data-more-list]")).toBeVisible();
  expect(await railItem("budget").boundingBox()).toEqual(pinned);
  const policy = page.locator('[data-rail-more="/company/policy"]');
  await expect(policy).toBeVisible();
  done = kept();
  await dragTo(page, policy, await edge(railItem("budget"), "after"));
  await done;
  await expect(more).toHaveAttribute("aria-expanded", "true");
  await expect.poll(async () => (await onRail()).slice(-2)).toEqual(["budget", "policy"]);
  done = kept();
  await dragTo(page, railItem("waiting"), await edge(more, "before"));
  await done;
  await expect(railItem("waiting")).toHaveCount(0);

  // A group goes with its pages, and the whole order is there after a reload.
  done = kept();
  await dragTo(
    page,
    rail.locator("[data-rail-group]", { hasText: "Money" }),
    await edge(rail.locator("[data-rail-group]", { hasText: "Research" }), "before"),
  );
  await done;
  const order = [
    "routines",
    "# Money",
    "budget",
    "policy",
    "# Research",
    "files",
    "board",
    "goals",
  ];
  await expect.poll(onRail).toEqual(order);
  await page.reload();
  await expect(railItem("policy")).toBeVisible({ timeout: 60_000 });
  await expect.poll(onRail).toEqual(order);

  // The server refuses a save: the rail goes back to the order it had.
  await page.route("**/rpc/settings/setMenu", (route) => route.abort());
  await dragTo(page, railItem("files"), await edge(railItem("routines"), "before"));
  await expect(page.locator("[data-sonner-toast][data-type=error]")).toBeVisible();
  await expect.poll(onRail).toEqual(order);
  await page.unroute("**/rpc/settings/setMenu");

  // The editor, from More's list: out of More into a group, a page dropped to start a group.
  await more.click();
  await rail.locator('[data-action="edit-menu"]').click();
  const editor = page.locator("[data-menu-editor]");
  const words = (id: string) => editor.locator(`[data-menu-item="${id}"] > span`).first();
  const inGroup = (index: number) =>
    editor
      .locator(`[data-menu-group="${index}"] [data-menu-item]`)
      .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-menu-item")));
  await expect(editor).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }
  await dragTo(page, words("waiting"), await edge(words("routines"), "before"));
  await expect.poll(() => inGroup(0)).toEqual(["waiting", "routines"]);
  await dragTo(page, words("goals"), await edge(editor.locator("[data-menu-more]"), "before"));
  await expect(editor.locator('[data-menu-more] [data-menu-item="goals"]')).toBeVisible();
  const add = editor.locator('[data-action="menu-add-group"]');
  await add.scrollIntoViewIfNeeded();
  await dragTo(page, words("board"), await edge(add, "before"));
  await expect.poll(() => inGroup(3)).toEqual(["board"]);
  const title = editor.locator('[data-menu-group="3"] input');
  await expect(title).toBeFocused();
  await title.fill("Work");
  await dragTo(
    page,
    editor.locator('[data-menu-group="3"] [data-menu-grip]'),
    await edge(editor.locator('[data-menu-group="2"]'), "before"),
  );
  await expect(editor.locator('[data-menu-group="2"] input')).toHaveValue("Work");
  done = kept();
  await page.locator('[data-action="menu-save"]').click();
  await done;
  await expect(editor).toHaveCount(0);
  await expect
    .poll(onRail)
    .toEqual([
      "waiting",
      "routines",
      "# Money",
      "budget",
      "policy",
      "# Work",
      "board",
      "# Research",
      "files",
    ]);

  // The next test starts from the standard menu.
  await setMenu(stack, cookies, null);
});

test("the rail folds to its icons and the list to faces, each from its own button, apart and kept", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  await resetAppearance(stack, cookies);
  await openWide(page, `/bots/${fixtures.ada}`);
  const rail = page.locator("nav[data-rail]");
  const board = rail.locator('a[data-rail-link="/board"]');
  const open = (await rail.boundingBox())?.width ?? 0;

  // The rail's button folds it to icons; each row keeps its link, its name and a tooltip, and the
  // list stays as it was.
  const railKept = saved(page);
  await page.locator('[data-fold="page-rail"]').click();
  await expect(rail).toHaveAttribute("data-folded", "");
  await railKept;
  expect((await rail.boundingBox())?.width ?? open, "the folded rail is narrow").toBeLessThan(
    open / 2,
  );
  const name = (await board.getAttribute("aria-label")) ?? "";
  expect(name, "a folded row keeps its name").not.toBe("");
  await expect(board).toHaveAttribute("title", name);
  await expect(sidebar(page)).not.toHaveAttribute("data-folded", "");

  // The list's own button folds it to faces and leaves the rail folded.
  const listKept = saved(page);
  await sidebar(page).locator('[data-fold="chat-list"]').click();
  await expect(sidebar(page)).toHaveAttribute("data-folded", "");
  await listKept;
  await expect(rail).toHaveAttribute("data-folded", "");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: null });

  // Both folds are kept with the person, and the folded rail still opens its pages.
  await page.reload();
  await expect(rail).toHaveAttribute("data-folded", "", { timeout: 60_000 });
  await expect(sidebar(page)).toHaveAttribute("data-folded", "");
  await board.click();
  await expect(page).toHaveURL(/\/board$/);
  await expect(board).toHaveAttribute("aria-current", "page");

  // Ctrl+Shift+B opens the rail again, and the list keeps its own fold.
  await page.locator("body").press("Control+Shift+B");
  await expect(rail).not.toHaveAttribute("data-folded", "");
  await expect(board.locator("span.truncate")).toBeVisible();
  await expect(sidebar(page)).toHaveAttribute("data-folded", "");

  await page.goto("about:blank");
  await resetAppearance(stack, cookies);
});

test("where the window's buttons stand at the start, the folded rail is narrower than their row and nothing slides under it", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  await resetAppearance(stack, cookies);
  // The overlay of the desktop app on a Mac, whose buttons stand at the window's start.
  await page.addInitScript(() => {
    const overlay = Object.assign(new EventTarget(), {
      visible: true,
      getTitlebarAreaRect: () => new DOMRect(90, 0, window.innerWidth - 90, 52),
    });
    Object.defineProperty(navigator, "windowControlsOverlay", { value: overlay });
    // A browser has no title bar area, so its measures (`env(titlebar-area-*)`) are given here.
    document.addEventListener("DOMContentLoaded", () => {
      const measures = document.createElement("style");
      measures.textContent =
        ":root { --ng-titlebar-h: 52px !important; --ng-titlebar-start: 90px !important; --ng-titlebar-end: 0px !important; }";
      document.head.append(measures);
    });
  });
  await openWide(page, `/bots/${fixtures.ada}`);
  const rail = page.locator("nav[data-rail]");
  const row = page.locator("[data-frame-nav]");
  const kept = saved(page);
  await row.locator('[data-fold="page-rail"]').click();
  await expect(rail).toHaveAttribute("data-folded", "");
  await kept;
  const box = async (target: Locator) => {
    const found = await target.boundingBox();
    if (!found) throw new Error("Nothing to measure.");
    return found;
  };
  const [black, column, fold, face] = await Promise.all([
    box(row),
    box(rail),
    box(sidebar(page).locator('[data-fold="chat-list"]')),
    box(page.locator("header [data-chat-title]")),
  ]);
  expect(column.width, "the rail is narrower than the row over it").toBeLessThan(black.width);
  expect(fold.x, "the list's head starts past the row").toBeGreaterThanOrEqual(black.width);
  const foldRail = await box(row.locator('[data-fold="page-rail"]'));
  const middle = (at: { y: number; height: number }) => at.y + at.height / 2;
  expect(Math.abs(middle(fold) - middle(foldRail)), "the list's head is on the row").toBeLessThan(
    2,
  );
  expect(Math.abs(middle(face) - middle(foldRail)), "the chat's name is on the row").toBeLessThan(
    3,
  );

  await rail.locator('a[data-rail-link="/board"]').click();
  await expect(sidebar(page)).toBeHidden();
  expect(
    (await box(page.locator("[data-pane]"))).y,
    "a page alone in the island starts under the row",
  ).toBeGreaterThanOrEqual(black.height - 1);

  await page.goto("about:blank");
  await resetAppearance(stack, cookies);
});

test("off the chat pages the list steps away, back and forward stay in the rail's top row, and Chats shows what is new", async ({
  page,
  owner,
  stack,
}, info) => {
  const { cookies } = await owner.session();
  await resetAppearance(stack, cookies);
  await openWide(page, `/bots/${fixtures.ada}`);
  const rail = page.locator("nav[data-rail]");
  const chats = rail.locator('a[data-rail-link="chats"]');
  const badge = chats.locator("[data-chats-badge]");
  const history = page.locator("[data-history]").filter({ visible: true });
  const overList = await history.boundingBox();
  const name = (await chats.locator("span.truncate").textContent()) ?? "";
  expect(name, "Chats names itself on the rail").not.toBe("");
  const quiet = (await badge.count()) === 0;

  // Off the chat pages the island holds the page alone and reaches the rail; in a browser the rail
  // runs up to the window's top, and back and forward stay where they stood.
  await rail.locator('a[data-rail-link="/board"]').click();
  await expect(page).toHaveURL(/\/board$/);
  await expect(chats).not.toHaveAttribute("aria-current", "page");
  await expect(sidebar(page)).toBeHidden();
  const [edge, pane, here] = await Promise.all([
    rail.boundingBox(),
    page.locator("[data-pane]").boundingBox(),
    history.boundingBox(),
  ]);
  expect(
    edge && pane && Math.abs(pane.x - (edge.x + edge.width)) < 1,
    "the page reaches the rail",
  ).toBe(true);
  expect(edge && Math.abs(edge.y) < 1, "the rail reaches the window's top").toBe(true);
  expect(
    overList &&
      here &&
      edge &&
      here.x + here.width <= edge.x + edge.width &&
      Math.abs(here.x - overList.x) < 1 &&
      Math.abs(here.y - overList.y) < 1,
    "back and forward stay in the rail's top row",
  ).toBe(true);
  // There is no list here to fold.
  await page.locator("body").press("Control+b");
  await expect(sidebar(page)).not.toHaveAttribute("data-folded", "");

  // Back returns to the chat with the list as it was; Forward leaves it again.
  await history.getByRole("button").first().click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));
  await expect(sideLink(page, fixtures.ada)).toBeVisible();
  await history.getByRole("button").nth(1).click();
  await expect(page).toHaveURL(/\/board$/);
  await expect(sidebar(page)).toBeHidden();

  // A reply from bora while the person is away marks Chats, and the mark says so in words.
  await rpc(
    stack,
    "bots/send",
    { botId: fixtures.bora, text: "smoke: news for the Chats mark" },
    cookies,
  );
  await expect(badge).toBeVisible({ timeout: 60_000 });
  await expect(chats).toHaveAccessibleName(new RegExp(`^${name} \\S`));

  // Reading bora clears it, when nothing else was new or waiting to begin with.
  await chats.click();
  await sideLink(page, fixtures.bora).click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}$`));
  if (quiet) await expect(badge).toHaveCount(0, { timeout: 30_000 });
  else unreached(info, "Chats without a mark", "another chat had news or waited when it began");
});

test("a topic opens from the Topics menu, answers apart, and is renamed, archived and brought back", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const marker = `topic ${Date.now().toString(36)}`;
  await openWide(page, `/bots/${fixtures.ada}`);
  const topics = page.locator('[data-menu="topics"]');
  const list = page.locator("[data-topics-panel]");
  const openTopics = async () => {
    await topics.click();
    await expect(list).toBeVisible();
  };
  await openTopics();
  await expect(list.locator('a[data-topic="main"]')).toHaveAttribute("aria-current", "page");
  await list.locator('[data-action="new-topic"]').click();
  await expect(page).toHaveURL(/\?topic=/, { timeout: 30_000 });
  const topic = new URL(page.url()).searchParams.get("topic") ?? "";
  expect(topic).not.toBe("");

  try {
    // The topic answers in its own thread; the Bot Chat never shows the message.
    const composer = page.locator("#composer");
    await expect(composer).toBeVisible({ timeout: 60_000 });
    await composer.fill(marker);
    await composer.press("Enter");
    await expect(
      page
        .getByRole("log")
        .locator("article")
        .filter({ hasText: `Fake reply: ${marker}` }),
    ).toBeVisible({ timeout: 120_000 });
    await expect(sidebar(page).locator(`[data-row-topic="${topic}"]`)).toBeVisible({
      timeout: 30_000,
    });
    await openTopics();
    await list.locator('a[data-topic="main"]').click();
    await expect(list).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));
    await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("log").getByText(marker, { exact: true })).toHaveCount(0);

    // Renamed on its row in the Topics panel; the chat's title then names it.
    await openTopics();
    await list.locator(`a[data-topic="${topic}"]`).click();
    await expect(page).toHaveURL(new RegExp(`topic=${topic}`));
    await openTopics();
    await list.locator(`a[data-topic="${topic}"]`).hover();
    await list.locator(`[data-topic-menu="${topic}"]`).click();
    await action(page, "rename-topic").click();
    const field = page.locator(`input[data-topic-title="${topic}"]`);
    await expect(field).toBeFocused();
    await field.fill(marker);
    await field.press("Enter");
    await expect(page.locator("[data-chat-title]")).toHaveText(marker, { timeout: 30_000 });
    await expect(list, "a rename keeps the panel open").toBeVisible();
    await page.keyboard.press("Escape");
    await expect(list).toHaveCount(0);

    // The header: how much the Bot thinks in the chat menu, and the details button for the side
    // panel with the topics.
    await page.locator("#chat-menu").click();
    await expect(page.locator('[role="menuitem"][data-tool="thinking"]')).toBeVisible();
    await page.keyboard.press("Escape");
    const details = page.locator('[data-tool="panel"]');
    await details.click();
    await expect(details).toHaveAttribute("aria-pressed", "true");
    const panel = page.locator("aside[data-chat-panel]");
    await expect(panel).toBeVisible({ timeout: 30_000 });
    await panel.locator('[data-panel-tab="topics"]').click();
    await expect(panel.locator(`a[data-topic="${topic}"]`)).toContainText(marker);
    await panel.locator("[data-close-panel]").click();
    await expect(panel).toHaveCount(0);

    // The row's "..." menu in the list of Bots pins it, and archives it out of the list.
    const rowMenu = () => sidebar(page).locator(`[data-topic-menu="${topic}"]`);
    await rowMenu().click();
    await action(page, "pin-topic").click();
    await expect
      .poll(async () => {
        const list = await rpc(stack, "topics/list", { botId: fixtures.ada }, cookies);
        return (
          Array.isArray(list) &&
          list.some(
            (each: unknown) =>
              typeof each === "object" &&
              each !== null &&
              "id" in each &&
              each.id === topic &&
              "pinned" in each &&
              each.pinned === true,
          )
        );
      })
      .toBe(true);
    await rowMenu().click();
    await action(page, "archive-topic").click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`), { timeout: 30_000 });
    await expect(page.locator("[data-chat-title]")).not.toHaveText(marker);
    await expect(sidebar(page).locator(`[data-row-topic="${topic}"]`)).toHaveCount(0);
    await openTopics();
    await list.locator('[data-action="archived-topics"]').click();
    await list.locator(`[data-archived-topic="${topic}"]`).click();
    await expect(page).toHaveURL(new RegExp(`topic=${topic}`), { timeout: 30_000 });
    await expect(page.locator("[data-chat-title]")).toHaveText(marker);
  } finally {
    // Leave ada's topics as they were: this run's topic archived.
    await rpc(stack, "topics/archive", { botId: fixtures.ada, topic, archived: true }, cookies);
  }
});

test("a Bot's topics open from its row without its chat, and on a phone from the chat's sheet", async ({
  page,
  owner,
  stack,
}) => {
  const { cookies } = await owner.session();
  const stamp = Date.now().toString(36);
  const made: string[] = [];
  const scan = async () => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const found = await scanAccessibility(page);
      expect(found, describeViolations(found)).toEqual([]);
    }
    await page.emulateMedia({ colorScheme: null });
  };
  try {
    for (const at of [1, 2, 3, 4]) {
      const title = `Topic ${at} ${stamp}`;
      const created = (await rpc(
        stack,
        "topics/create",
        { botId: fixtures.bora, title },
        cookies,
      )) as { id: string };
      made.push(created.id);
    }

    // Beside another Bot's chat, the row's menu starts a topic and opens it.
    await openWide(page, `/bots/${fixtures.ada}`);
    await page.locator(`[data-row-menu="${fixtures.bora}"]`).press("Enter");
    await action(page, "new-topic").click();
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}\\?topic=`), {
      timeout: 30_000,
    });
    made.push(new URL(page.url()).searchParams.get("topic") ?? "");

    // Wide, beside another Bot's chat: the chip opens the list from the keyboard, the chat stays.
    await openWide(page, `/bots/${fixtures.ada}`);
    const row = sidebar(page).locator(`[data-roster-item="${fixtures.bora}"]`);
    const chip = row.locator("[data-topics-toggle]");
    await expect(chip).toHaveAttribute("aria-expanded", "false", { timeout: 30_000 });
    await chip.press("Enter");
    await expect(chip).toHaveAttribute("aria-expanded", "true");
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}$`));
    await expect(row.locator("[data-row-topic]")).toHaveCount(3);
    await row.locator("[data-row-more-topics]").click();
    await expect.poll(() => row.locator("[data-row-topic]").count()).toBeGreaterThan(3);
    const topic = made[0] ?? "";
    const link = row.locator(`[data-row-topic="${topic}"]`);
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(sideLink(page, fixtures.bora)).not.toHaveAttribute("aria-current", "page");
    await scan();

    // Renaming in the row gives the focus back to the topic.
    await row.locator(`[data-topic-menu="${topic}"]`).click();
    await action(page, "rename-topic").click();
    const field = row.locator(`input[data-topic-title="${topic}"]`);
    await expect(field).toBeFocused();
    await field.press("Escape");
    await expect(link).toBeFocused();

    // Folded with its topic open, the Bot's row marks where the person is.
    await chip.click();
    await expect(sideLink(page, fixtures.bora)).toHaveAttribute("aria-current", "page");

    // On a phone the same chip opens the list on the home, and the chat's button the sheet.
    await page.setViewportSize(PHONE);
    await page.goto("/");
    const phoneRow = page.locator(`main [data-roster-item="${fixtures.bora}"]`);
    await phoneRow.locator("[data-topics-toggle]").click({ timeout: 60_000 });
    await expect(phoneRow.locator("[data-row-topic]").first()).toBeVisible();
    await scan();
    await phoneRow.locator("[data-row-more-topics]").click();
    await phoneRow.locator(`[data-row-topic="${topic}"]`).click();
    await expect(page).toHaveURL(new RegExp(`topic=${topic}`));
    await page.locator('[data-menu="topics"]').click();
    const sheet = page.locator("dialog[open]");
    await expect(sheet.locator(`a[data-topic="${topic}"]`)).toHaveAttribute("aria-current", "page");
    await scan();
    await sheet.locator('a[data-topic="main"]').click();
    await expect(sheet).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}$`));
  } finally {
    for (const topic of made)
      await rpc(stack, "topics/archive", { botId: fixtures.bora, topic, archived: true }, cookies);
  }
});

test("pinned topics are put in order by dragging and from the menu, and a topic wears the icon it was given", async ({
  page,
  owner,
  stack,
}, info) => {
  const { cookies } = await owner.session();
  const stamp = Date.now().toString(36);
  const made: string[] = [];
  const shot = async (name: string) =>
    info.attach(name, { body: await page.screenshot(), contentType: "image/png" });
  try {
    for (const at of [1, 2, 3]) {
      const { id } = (await rpc(
        stack,
        "topics/create",
        { botId: fixtures.bora, title: `Order ${at} ${stamp}` },
        cookies,
      )) as { id: string };
      made.push(id);
      await rpc(stack, "topics/pin", { botId: fixtures.bora, topic: id, pinned: true }, cookies);
    }
    const [one, two, three] = made as [string, string, string];
    await rpc(stack, "topics/order", { botId: fixtures.bora, topics: made }, cookies);

    await openWide(page, `/bots/${fixtures.bora}`);
    const row = sidebar(page).locator(`[data-roster-item="${fixtures.bora}"]`);
    const links = row.locator("[data-row-topic]");
    // The topic active last shows after the pinned ones, whichever it is.
    const order = async () =>
      (
        await links.evaluateAll((all) => all.map((each) => each.getAttribute("data-row-topic")))
      ).filter((id) => id !== null && made.includes(id));
    await expect.poll(order, { timeout: 30_000 }).toEqual([one, two, three]);

    // A pointer drags the first under the last, and the release opens nothing.
    const from = await row.locator(`[data-row-topic="${one}"]`).boundingBox();
    const to = await row.locator(`[data-row-topic="${three}"]`).boundingBox();
    if (!from || !to) throw new Error("the topics have no place on the screen");
    await page.mouse.move(from.x + 40, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 40, from.y + from.height / 2 + 12, { steps: 4 });
    await page.mouse.move(to.x + 40, to.y + to.height / 2 + 4, { steps: 12 });
    await shot("order-dragging");
    await page.mouse.up();
    await expect.poll(order).toEqual([two, three, one]);
    await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}$`));

    // The menu does the same, and the order outlives the page.
    // The Bot may have other pinned topics after these, so only the first one's end is certain.
    await row.locator(`[data-topic-menu="${two}"]`).press("Enter");
    await expect(action(page, "topic-up")).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");
    await expect(action(page, "topic-up")).toHaveCount(0);
    await row.locator(`[data-topic-menu="${one}"]`).press("Enter");
    await action(page, "topic-up").click();
    await expect.poll(order).toEqual([two, one, three]);
    await page.reload();
    await expect.poll(order, { timeout: 30_000 }).toEqual([two, one, three]);

    await row.locator(`[data-topic-menu="${one}"]`).press("Enter");
    await action(page, "topic-icon").click();
    const sheet = page.locator("dialog[open]");
    // The first icon alone takes Tab; the arrows walk the rest.
    await expect(sheet.locator("[data-topic-icon]").first()).toBeVisible({ timeout: 30_000 });
    await sheet.locator('[data-topic-icon][tabindex="0"]').press("ArrowRight");
    await expect(sheet.locator("[data-topic-icon]").nth(1)).toBeFocused();
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      const found = await scanAccessibility(page);
      expect(found, describeViolations(found)).toEqual([]);
      await shot(`topic-icons-${colorScheme}`);
    }
    await choose(page, sheet.locator('[data-action="icon-category"]'), "animals");
    await expect(sheet.locator('[data-topic-icon="paw-print"]')).toBeVisible();
    await expect(sheet.locator("[data-icon-category]")).toHaveCount(1);
    await shot("topic-icons-category");
    // The search stays inside the chosen category, and a rocket is no animal.
    await choose(page, sheet.locator('[data-action="icon-category"]'), "all");
    await sheet.getByRole("searchbox").fill("rocket");
    await sheet.locator('[data-topic-icon="rocket"]').click();
    await expect(sheet).toHaveCount(0);
    const link = row.locator(`[data-row-topic="${one}"]`);
    await expect(row.locator('[data-stop-icon="rocket"]')).toBeVisible();
    await expect(link).toBeFocused();
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await shot(`topic-icon-row-${colorScheme}`);
    }
    await page.locator('[data-menu="topics"]').click();
    await expect(page.locator('[data-topics-panel] [data-stop-icon="rocket"]')).toBeVisible();
    await shot("topic-icon-panel");
  } finally {
    for (const topic of made) {
      await rpc(stack, "topics/pin", { botId: fixtures.bora, topic, pinned: false }, cookies);
      await rpc(stack, "topics/archive", { botId: fixtures.bora, topic, archived: true }, cookies);
    }
  }
});

test("a Bot's page opens from the Topics menu and from the Bots page, and its computer from the chat menu", async ({
  page,
}) => {
  await openWide(page, `/bots/${fixtures.ada}`);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: null });

  await page.locator('[data-menu="topics"]').click();
  await page.locator('[data-topics-panel] [data-action="bot-page"]').click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.ada}/about$`));

  // In the wide frame a card on the Bots page chooses bora for the summary beside the cards; its
  // close hands the focus back to the card, and its Details opens bora's page. Bora's chat's menu
  // then opens bora's computer.
  await page.goto("/bots");
  const boraCard = page.locator(`main [data-bot-card="${fixtures.bora}"]`);
  const summary = page.locator(`[data-bot-summary="${fixtures.bora}"]`);
  await boraCard.click();
  await expect(summary).toBeVisible();
  await expect(boraCard).toHaveAttribute("aria-pressed", "true");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: null });
  await summary.getByRole("button").click();
  await expect(summary).toHaveCount(0);
  await expect(boraCard).toBeFocused();
  await page.keyboard.press("Enter");
  await summary.locator(`a[href="/bots/${fixtures.bora}/about"]`).click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}/about$`));
  await page.goto(`/bots/${fixtures.bora}`);
  await settleChat(page, fixtures.bora);
  await page.locator("#chat-menu").click();
  await page.locator('[role="menuitem"][data-item="computer"]').click();
  await expect(page).toHaveURL(new RegExp(`/bots/${fixtures.bora}/computer$`));
});

test("a page whose code an update removed loads the new version and opens; code that stays missing offers to load again", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  // The budget route's own code file, as the router loads it the moment the page opens.
  const budgetCode = (url: URL) =>
    url.pathname.endsWith("/routes/_auth/company/budget.tsx") && url.search.includes("tsr-split");
  const budget = page.getByRole("heading", { level: 1, name: /^(Bütçe|Budget)$/ });
  let refused = 0;
  await page.route(
    budgetCode,
    (route) => {
      refused += 1;
      return route.abort();
    },
    { times: 1 },
  );
  await page.goto("/company/budget");
  await expect(budget, "the page loads again and opens with the code the server has").toBeAttached({
    timeout: 30_000,
  });
  expect(refused).toBe(1);
  await expect(page.getByRole("alert")).toHaveCount(0);

  // Missing again within the minute: no second load, the page says so and offers it.
  await page.route(budgetCode, (route) => route.abort());
  await page.goto("/company/budget");
  const failed = page.getByRole("alert");
  await expect(failed).toContainText(/Bu sayfa açılamadı\.|This page couldn’t open\./, {
    timeout: 30_000,
  });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: null });
  await page.unroute(budgetCode);
  const again = failed.getByRole("button", { name: /^(Yeniden yükle|Load again)$/ });
  await again.focus();
  await page.keyboard.press("Enter");
  await expect(budget).toBeAttached({ timeout: 30_000 });
});

test.describe("the menu under a finger", () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test("a held page is dragged out of More onto the menu and back, and the menu stays open", async ({
    page,
    owner,
    stack,
  }) => {
    const { cookies } = await owner.session();
    await setMenu(stack, cookies, [{ title: null, items: ["waiting", "board", "routines"] }]);
    await page.goto("/");
    await page.locator("header [data-menu-open]").tap({ timeout: 60_000 });
    const rail = page.locator("dialog[open] [data-rail]");
    const more = rail.locator('[data-menu="rail-more"]');
    const pinned = rail.locator('[data-rail-item="goals"]');
    const cdp = await page.context().newCDPSession(page);
    /** Holds `from` until it lifts, then carries it to a share of the height of `to`. */
    const carry = async (from: Locator, to: Locator, share: number) => {
      // A trial click waits until a row that is still sliding in stands where it stays.
      await from.click({ trial: true });
      const [start, end] = [await from.boundingBox(), await to.boundingBox()];
      if (!start || !end) throw new Error("Nothing to drag on screen.");
      const [x, y] = [start.x + 50, start.y + start.height / 2];
      const [toX, toY] = [end.x + end.width / 2, end.y + end.height * share];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
      await page.waitForTimeout(400);
      for (let step = 1; step <= 12; step += 1)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: x + ((toX - x) * step) / 12, y: y + ((toY - y) * step) / 12 }],
        });
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };

    await more.tap();
    const listed = page.locator('[data-rail-more="/company/goals"]');
    await expect(listed).toBeVisible();
    await carry(listed, rail.locator('[data-rail-item="board"]'), 0.8);
    await expect(pinned).toBeVisible();
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(rail, "the drop does not close the menu").toBeVisible();

    await carry(pinned, more, 0.5);
    await expect(pinned).toHaveCount(0);
    await expect(rail).toBeVisible();

    // The next test starts from the standard menu.
    await setMenu(stack, cookies, null);
  });
});

test.describe("installed on a phone's home screen", () => {
  test.use({ viewport: PHONE, hasTouch: true, isMobile: true });

  test("a pull from the top loads the page again; a short pull lets go without a load", async ({
    page,
  }) => {
    // iOS marks an app opened from the home screen with navigator.standalone.
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "standalone", { value: true, configurable: true }),
    );
    await page.goto("/company/budget");
    await expect(page.getByRole("heading", { level: 1, name: /^(Bütçe|Budget)$/ })).toBeAttached();
    const disc = page.locator("[data-pull]");
    const cdp = await page.context().newCDPSession(page);
    const pull = async (to: number, beforeLift?: () => Promise<void>) => {
      const at = (y: number) => [{ x: 195, y }];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(200) });
      for (let step = 1; step <= 12; step += 1)
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: at(200 + ((to - 200) * step) / 12),
        });
      await beforeLift?.();
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await page.evaluate(() => Reflect.set(window, "pullMark", true));

    await pull(260, () => expect(disc).not.toHaveAttribute("data-armed"));
    await expect(disc).toHaveAttribute("data-pull", "idle");
    expect(await page.evaluate(() => Reflect.get(window, "pullMark"))).toBe(true);

    const loaded = page.waitForEvent("load");
    await pull(420, () => expect(disc).toHaveAttribute("data-armed"));
    await loaded;
    expect(await page.evaluate(() => Reflect.get(window, "pullMark"))).toBeUndefined();
    await expect(page).toHaveURL(/\/company\/budget$/);
  });
});

test.describe("what a person hides, pins and widens", () => {
  test.afterEach(async ({ page, owner, stack }) => {
    const { cookies } = await owner.session();
    await page.goto("about:blank");
    await resetAppearance(stack, cookies);
  });

  test("both sidebars go out of sight and come back by the button and the key, kept with the person", async ({
    page,
  }) => {
    await page.setViewportSize(DESK);
    await page.goto("/");
    await expect(sideLink(page, fixtures.ada)).toBeVisible();
    const columns = page.locator('[data-fold="columns"]');
    const hid = saved(page);
    await columns.click();
    await expect(sidebar(page)).toBeHidden();
    await expect(page.locator("#page-rail")).toHaveCount(0);
    await expect(columns, "the press keeps its focus").toBeFocused();
    await hid;
    expect(describeViolations(await scanAccessibility(page))).toBe("");

    await page.reload();
    await expect(columns).toBeVisible({ timeout: 60_000 });
    await expect(sidebar(page)).toBeHidden();
    const shown = saved(page);
    await page.keyboard.press("Control+.");
    await expect(sideLink(page, fixtures.ada)).toBeVisible();
    await expect(page.locator("#page-rail")).toBeVisible();
    await shown;
  });

  test("a pinned Bot leads the list for the person until it is unpinned", async ({ page }) => {
    await page.setViewportSize(DESK);
    await page.goto("/");
    const row = sideLink(page, fixtures.bora);
    await expect(row).toBeVisible();
    const menuOf = async (item: string) => {
      await row.click({ button: "right" });
      const kept = saved(page);
      await action(page, item).click();
      await kept;
    };
    await menuOf("pin");
    await expect(block(page, ":pinned").locator("a[data-roster-link]")).toHaveCount(1);
    await expect(row).toHaveCount(1);
    expect((await blockOrder(page))[0]).toBe(":pinned");
    expect(describeViolations(await scanAccessibility(page))).toBe("");
    await page.reload();
    await expect(block(page, ":pinned")).toBeVisible({ timeout: 60_000 });

    // Dragged onto the pinned chats another Bot joins them; both leave through their menus.
    const top = await block(page, ":pinned").boundingBox();
    if (!top) throw new Error("The pinned chats are not on screen.");
    const joined = saved(page);
    await dragTo(page, sideLink(page, fixtures.ada), {
      x: top.x + top.width / 2,
      y: top.y + top.height / 2,
    });
    await joined;
    await expect(block(page, ":pinned").locator("a[data-roster-link]")).toHaveCount(2);
    await menuOf("pin");
    await sideLink(page, fixtures.ada).click({ button: "right" });
    await action(page, "pin").click();
    await expect(block(page, ":pinned")).toHaveCount(0);
  });

  test("a chat takes the width the person chooses", async ({ page }) => {
    await page.setViewportSize(DESK);
    await settleChat(page, fixtures.ada);
    const composer = page.locator("#composer");
    const width = async () => (await composer.boundingBox())?.width ?? 0;
    const usual = await width();
    await page.locator("#chat-menu").click();
    await page.locator('[data-item="width"]').click();
    const kept = saved(page);
    await page.locator('[data-width="full"]').click();
    await expect.poll(width).toBeGreaterThan(usual + 100);
    await kept;
    await page.goto("/settings/profile");
    const setting = page.locator("#settings-chat-width input:checked");
    await expect(setting).toHaveValue("full");
    // The workspace button's panel holds the same choice.
    await page.locator('[data-menu="company-switcher"]').click();
    await page.locator('[data-account="chat-width"] label:has(input[value="wide"])').click();
    await expect(setting).toHaveValue("wide");
  });
});
