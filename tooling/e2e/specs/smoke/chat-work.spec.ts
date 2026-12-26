import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Page, Route } from "@playwright/test";

import { workingFolder } from "../../src/files.ts";
import { devHermesHome } from "../../src/paths.ts";

import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import { Refused, rpc } from "../../src/account.ts";
import { unreached } from "../../src/capture.ts";
import { settleChat } from "../../src/chat.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// How a Bot's work shows in its chat, with bora of the development Hermes. The fake model plays a
// scripted turn for a message holding "[[scenario: <name>]]" (scripts/dev/fake-model.mjs): steps,
// a plan, helpers, thinking, files a reply hands over and a routine it sets up. "hold" keeps the
// turn running so a capture sees it live.

const composer = (page: Page) => page.locator("#composer");
const log = (page: Page) => page.getByRole("log");
const stop = (page: Page) => page.locator("#chat-stop");

async function openChat(page: Page): Promise<void> {
  await page.goto(`/bots/${fixtures.bora}`);
  await expect(composer(page)).toBeVisible({ timeout: 60_000 });
}

async function say(page: Page, text: string): Promise<void> {
  await composer(page).fill(text);
  await composer(page).press("Enter");
  await expect(log(page).getByText(text, { exact: true }).last()).toBeVisible();
}

/** The page as it stands passes the WCAG 2.2 AA scan in both themes. */
async function accessible(page: Page): Promise<void> {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: null });
}

/** The WCAG contrast ratio of two `#rrggbb` colours. */
function contrast(one: string, other: string): number {
  const luminance = (hex: string) => {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
      const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [high = 0, low = 0] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}

/** The hue of a `#rrggbb` colour in degrees, as HSL measures it, or null for a grey. */
function hueOf(hex: string): number | null {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(
    (at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255,
  );
  const high = Math.max(r, g, b);
  const spread = high - Math.min(r, g, b);
  if (spread < 0.08) return null;
  const sector =
    high === r ? (g - b) / spread : high === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return (sector * 60 + 360) % 360;
}

/** No turn of an earlier test still runs: a live one is stopped and the stop seen through. */

test("steps fold into one past-tense line that opens the list of steps, and the reply renders its Markdown", async ({
  page,
  capture,
  stack,
}) => {
  await settleChat(page, fixtures.bora);
  // The history reads during and after the turn are held, so the steps are opened on the reply as
  // it was drawn live before the stored reply takes its place.
  const HISTORY = /\/rpc\/bots\/history/;
  const held: Route[] = [];
  await page.route(HISTORY, (route) => void held.push(route));
  await say(page, "Tidy the notes [[scenario: steps]]");
  // This message's reply, not an earlier run's with the same words: while the history is held the
  // message stays pending, and its reply is drawn after it under one key from start to end.
  const mine = log(page)
    .locator('[data-role="user"][data-pending]')
    .locator("xpath=following::article")
    .filter({ hasText: "Here is what I found." });
  await expect(mine).toHaveCount(1, { timeout: 60_000 });
  const reply = log(page).locator(`article[data-entry="${await mine.getAttribute("data-entry")}"]`);
  await expect(reply).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });
  await expect(mine, "the ended reply stays under the message it answers").toHaveCount(1);
  // The Markdown: a table, a code block with its copy button, a link that opens safely.
  await expect(reply.locator("table")).toBeVisible();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: stack.web,
  });
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await reply.locator('[data-copy-table="csv"]').click();
  expect(await clipboard(), "the table as CSV").toBe(
    "Step,Result\r\nRead the plan,Not found\r\nSearch files,1 match",
  );
  await reply.locator('[data-copy-table="markdown"]').click();
  expect(await clipboard(), "the table as Markdown").toBe(
    "| Step | Result |\n| --- | --- |\n| Read the plan | Not found |\n| Search files | 1 match |",
  );
  await expect(reply.locator("pre code")).toHaveText("echo ready");
  const link = reply.locator('a[href="https://example.com/novogent"]');
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  // The steps: one summary line, opened by keyboard.
  const summary = reply.locator("button[aria-expanded]").first();
  await expect(summary).toHaveAttribute("aria-expanded", "false");
  await summary.focus();
  await page.keyboard.press("Enter");
  await expect(summary).toHaveAttribute("aria-expanded", "true");
  await expect(reply.locator("ol li").first()).toBeVisible();

  const pending = log(page).locator('[data-role="user"][data-pending]');
  await expect(pending, "no history read has been answered yet").toHaveCount(1);
  await expect(pending, "the Bot took it, with no history read").toHaveAttribute(
    "data-pending",
    "sent",
  );
  await expect.poll(() => held.length, "the read after the turn is held").toBeGreaterThan(0);
  const opened = await summary.elementHandle();
  // Every held read gets the history as it stands now, so the first answer drawn both settles the
  // person's message and takes the reply over, in one render.
  const latest = await held[held.length - 1]?.fetch();
  if (!latest) throw new Error("no history read was held");
  const answer = { status: latest.status(), headers: latest.headers(), body: await latest.body() };
  for (const route of held.splice(0)) await route.fulfill(answer);
  // Removing the route lets a read made since through, and every later one.
  await page.unroute(HISTORY);
  await expect(pending).toHaveCount(0, { timeout: 30_000 });
  expect(await opened?.evaluate((node) => node.isConnected), "the reply is not drawn anew").toBe(
    true,
  );
  await expect(summary, "the steps stay open").toHaveAttribute("aria-expanded", "true");
  await expect(summary, "focus stays on them").toBeFocused();
  // What a step did is the person's to copy: a command, a file, an error.
  await reply.locator("ol li").first().click({ clickCount: 3 });
  expect(
    await page.evaluate(() => window.getSelection()?.toString().trim() ?? ""),
    "a step's words can be selected",
  ).not.toBe("");
  await page.evaluate(() => window.getSelection()?.removeAllRanges());

  await capture("chat-steps-done", async (each) => {
    await openChat(each);
    const last = log(each).locator("article").filter({ hasText: "Here is what I found." }).last();
    await expect(last).toBeVisible({ timeout: 60_000 });
    await last.locator("button[aria-expanded]").first().click();
    await expect(last.locator("ol li").first()).toBeVisible();
  });
});

test("a running step shows on the live work line, and Stop ends the turn with a quiet note", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Tidy the notes again [[scenario: steps hold]]");
  const live = log(page).locator('article[aria-busy="true"]');
  // The held step is a command that runs for a minute.
  await expect(live.locator('[aria-live="polite"]')).toBeVisible({ timeout: 60_000 });
  await expect(live.locator(".text-shimmer").first()).toBeVisible();
  // The line holds the latest step and folds the ones before it until a tap, as the setting says.
  const fold = live.locator('[aria-live="polite"] button[aria-expanded]');
  await expect(fold).toHaveAttribute("aria-expanded", "false");
  const list = page.locator(`[id="${await fold.getAttribute("aria-controls")}"]`);
  await expect(list).toHaveCount(0);
  await fold.click();
  await expect(fold).toHaveAttribute("aria-expanded", "true");
  await expect(list.locator("li").first()).toBeVisible();
  await fold.click();
  await expect(list).toHaveCount(0);

  await capture("chat-step-running", async (each) => {
    await openChat(each);
    await expect(log(each).locator('article[aria-busy="true"] [aria-live="polite"]')).toBeVisible({
      timeout: 60_000,
    });
    await expect(stop(each)).toBeVisible();
  });

  await expect(stop(page)).toBeVisible();
  await stop(page).click();
  await expect(live).toHaveCount(0, { timeout: 100_000 });
  await capture("chat-stopped", async (each) => {
    await openChat(each);
    await expect(log(each).locator("article").last()).toBeVisible({ timeout: 60_000 });
  });
});

test("the plan card ticks off in place while the Bot works, and stays with the reply", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Plan the report [[scenario: plan hold]]");
  const card = log(page).locator('article[aria-busy="true"] section').first();
  await expect(card).toBeVisible({ timeout: 60_000 });
  await expect(card.locator("li")).toHaveCount(3);

  await capture("chat-plan-live", async (each) => {
    await openChat(each);
    await expect(log(each).locator('article[aria-busy="true"] section li')).toHaveCount(3, {
      timeout: 60_000,
    });
  });

  // Escape with nothing else open stops the reply.
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.keyboard.press("Escape");
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 100_000 });

  await say(page, "Plan it fully [[scenario: plan]]");
  const done = log(page).locator("article").filter({ hasText: "The plan is done" }).last();
  await expect(done).toBeVisible({ timeout: 60_000 });
  await expect(done.locator("section li")).toHaveCount(3);
  await capture("chat-plan-done", async (each) => {
    await openChat(each);
    await expect(
      log(each)
        .locator("article")
        .filter({ hasText: "The plan is done" })
        .last()
        .locator("section li"),
    ).toHaveCount(3, { timeout: 60_000 });
  });
});

test("helpers show what each one does, can be stopped, and leave what they brought in the chat", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Find dinner ideas [[scenario: helpers hold]]");
  const helpers = page.locator("[data-helper]");
  await expect(helpers).toHaveCount(2, { timeout: 60_000 });
  await expect(helpers.getByText("Find three recipe ideas", { exact: false })).toBeVisible();

  await capture("chat-helpers-live", async (each) => {
    await openChat(each);
    await expect(each.locator("[data-helper]")).toHaveCount(2, { timeout: 60_000 });
  });

  // Its row opens the steps it took and a line that reaches it while it works.
  const first = helpers.first().locator("xpath=..");
  await helpers.first().locator("button[aria-expanded]").click();
  await expect(first.locator("[data-helper-steps]")).toBeVisible({ timeout: 30_000 });
  await first.getByRole("textbox").fill("Only vegetarian ones");
  await first.getByRole("textbox").press("Enter");
  await expect(first.locator('[data-helper-told="taken"]')).toBeVisible({ timeout: 30_000 });
  await expect(first.getByRole("textbox")).toHaveValue("");

  // Stopping one helper leaves the other one out; stopping that one too brings them both back.
  const stops = helpers.locator("button:not([aria-expanded])");
  await stops.first().click();
  await expect(stops).toHaveCount(1, { timeout: 30_000 });
  await stops.click();
  // Hermes reports them back in a turn of its own, whose first line keeps what each one brought.
  const back = log(page)
    .locator("button[aria-expanded]")
    .filter({ has: page.locator('[data-wake="helpers"]') })
    .last();
  await expect(back).toBeVisible({ timeout: 60_000 });
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
  await page.reload();
  await back.click();
  await expect(page.locator('[data-helper][data-status="stopped"]')).toHaveCount(2);
});

test("a helper's own helpers stand under it while they work; one can be stopped, and Stop ends the rest", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Get the launch ready [[scenario: helpers-mixed hold]]");
  const lead = (each: Page) =>
    each.getByRole("listitem").filter({
      has: each.locator(":scope > [data-helper]", { hasText: "Plan the launch week" }),
    });
  const own = (each: Page) => lead(each).getByRole("list").locator("[data-helper]");
  await expect(own(page)).toHaveCount(2, { timeout: 90_000 });
  await expect(own(page).filter({ hasText: "Book the room" })).toBeVisible();
  await capture("chat-helpers-tree", async (each) => {
    await openChat(each);
    await expect(own(each)).toHaveCount(2, { timeout: 60_000 });
  });
  await own(page).locator("button:not([aria-expanded])").first().click();
  await expect(own(page).and(page.locator('[data-status="stopped"]'))).toHaveCount(1, {
    timeout: 30_000,
  });
  // Stopping a later reply leaves the helpers at work, and the list says so; Stop then ends them.
  const writing = log(page).locator('article[aria-busy="true"]');
  await expect(writing).toHaveCount(0, { timeout: 60_000 });
  await say(page, "Plan the party [[scenario: plan hold]]");
  await expect(writing).toHaveCount(1, { timeout: 30_000 });
  await page.locator("#chat-stop").click();
  await expect(writing).toHaveCount(0, { timeout: 30_000 });
  await expect(page.locator('[data-helper][data-status="running"]')).not.toHaveCount(0);
  await expect(
    page.locator(`aside#chat-list a[data-roster-link="${fixtures.bora}"]`),
  ).toContainText(/helpers? (is|are) at work|yardımcı çalışıyor/i);
  await page.locator("#chat-stop").click();
  await expect(page.locator("#chat-stop")).toBeHidden({ timeout: 30_000 });
});

test("a helper that fails says so beside the ones that came back", async ({ page }) => {
  await settleChat(page, fixtures.bora);
  const tag = randomBytes(3).toString("hex");
  await say(page, `Get the launch ready ${tag} [[scenario: helpers-mixed]]`);
  // Hermes tells of the failure at once and of all three when the last one is back.
  const lines = log(page)
    .locator('[data-role="user"]', { hasText: tag })
    .locator('xpath=following::button[@aria-expanded][.//*[@data-wake="helpers"]]');
  await expect(lines).toHaveCount(2, { timeout: 90_000 });
  const back = lines.last();
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
  await page.reload();
  await back.click();
  const failed = page.locator('[data-helper][data-status="failed"]');
  await expect(failed).toHaveCount(1);
  await expect(failed).toContainText("Read the supplier's bill");
  const done = page.locator('[data-helper][data-status="done"]').first();
  await done.locator("button[aria-expanded]").click();
  await expect(done.locator("xpath=..")).toContainText("Found what was asked for");
  await expect(done.locator("xpath=..").locator("[data-helper-steps]")).toBeVisible();
});

test("thinking streams before the reply and folds into one line", async ({ page }) => {
  await settleChat(page, fixtures.bora);
  const tag = randomBytes(3).toString("hex");
  await say(page, `Think first ${tag} [[scenario: thinking]]`);
  // Its own reply, not an earlier run's with the same words: the turn drawn right after its message.
  const reply = log(page)
    .locator('[data-role="user"]', { hasText: tag })
    .locator("xpath=following::article[1]");
  await expect(reply).toContainText("after a moment of thought", { timeout: 60_000 });
  await expect(reply.locator("button[aria-expanded]").first()).toBeVisible();
});

test("a picture a step looked at shows under its line, served from the workspace", async ({
  page,
}) => {
  // A one-pixel PNG in the development workspace, which the server may serve.
  const dir = join(workingFolder(), "novogent-scratch");
  mkdirSync(dir, { recursive: true });
  const picture = join(dir, "smoke-picture.png");
  writeFileSync(
    picture,
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ),
  );
  await settleChat(page, fixtures.bora);
  await say(page, `Look at this [[scenario: image ${picture}]]`);
  const reply = log(page).locator("article").filter({ hasText: "small test image" }).last();
  await expect(reply).toBeVisible({ timeout: 60_000 });
  await expect(reply.locator("img")).toBeVisible({ timeout: 30_000 });
});

test("a command left running in the background shows with Stop, and goes once it exits", async ({
  page,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Start the export [[scenario: background]]");
  const reply = log(page).locator("article").filter({ hasText: "Started it in the background." });
  await expect(reply.last()).toBeVisible({ timeout: 60_000 });
  const running = page
    .getByRole("status")
    .filter({ has: page.locator("code", { hasText: "sleep 8" }) });
  await expect(running).toBeVisible({ timeout: 30_000 });
  await expect(running.getByRole("button")).toBeVisible();
  // Hermes still lists the command after it exits; the chat must not.
  await expect(running).toHaveCount(0, { timeout: 45_000 });
});

/** A small bar chart drawn by the browser, as PNG bytes. */
async function chartPng(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    canvas.height = 280;
    const draw = canvas.getContext("2d");
    if (!draw) throw new Error("no 2d canvas");
    draw.fillStyle = "#ffffff";
    draw.fillRect(0, 0, 480, 280);
    draw.fillStyle = "#4f6bed";
    [120, 180, 95, 210].forEach((value, index) =>
      draw.fillRect(50 + index * 105, 250 - value, 70, value),
    );
    draw.fillStyle = "#30333a";
    draw.fillRect(30, 250, 420, 2);
    return canvas.toDataURL("image/png");
  });
  return Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
}

test("a reply's chart shows in place and its sheet is a card that downloads; a moved file says so", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const dir = join(workingFolder(), "novogent-scratch");
  mkdirSync(dir, { recursive: true });
  const name = `smoke-sales-${randomBytes(3).toString("hex")}.csv`;
  const chart = join(dir, "smoke-chart.png");
  const sheet = join(dir, name);
  await settleChat(page, fixtures.bora);
  writeFileSync(chart, await chartPng(page));
  writeFileSync(sheet, "region,total\nNorth,120\nSouth,180\n");
  await say(page, `Send the quarter [[scenario: deliver ${chart} ${sheet}]]`);
  const reply = log(page)
    .locator("article")
    .filter({ has: page.locator(`[data-file="${name}"]`) });
  await expect(reply).toBeVisible({ timeout: 60_000 });
  await expect(reply).toContainText("Here is the quarter at a glance");
  await expect(reply, "the MEDIA line and the path are not words").not.toContainText("MEDIA:");
  await expect(reply).not.toContainText(sheet);
  await expect(reply.locator("img")).toBeVisible({ timeout: 30_000 });

  // The card downloads the file under its own name, by keyboard.
  const card = reply.locator(`[data-file="${name}"]`);
  await card.locator("[data-download]").focus();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.keyboard.press("Enter"),
  ]);
  expect(download.suggestedFilename()).toBe(name);
  expect(readFileSync(await download.path(), "utf8")).toBe("region,total\nNorth,120\nSouth,180\n");

  // It lies in the working folder: beside a wide chat the card opens it in the side panel.
  await card.locator("[data-open]").click();
  const panel = page.locator("aside[data-chat-panel]");
  await expect(panel.locator(`[data-panel-reader="${name}"]`)).toContainText("North", {
    timeout: 60_000,
  });
  // The file changes while it is open: a table waits to be asked before it shows the new rows.
  writeFileSync(sheet, "region,total\nNorth,120\nSouth,180\nEast,95\n");
  const newer = panel.locator('[data-file-version="newer"]');
  await expect(newer).toBeVisible({ timeout: 30_000 });
  await expect(panel.locator(`[data-panel-reader="${name}"]`)).not.toContainText("East");
  await newer.locator('[data-action="show-newer"]').click();
  await expect(panel.locator(`[data-panel-reader="${name}"]`)).toContainText("East", {
    timeout: 30_000,
  });
  await expect(newer).toHaveCount(0);
  // The chart opens in a lightbox inside the app's window, and the panel under it keeps its file
  // and its width. Escape closes the lightbox alone, focus back on the chart.
  const width = () => panel.evaluate((node) => node.getBoundingClientRect().width);
  const before = await width();
  const picture = reply.locator("[data-picture]");
  const lightbox = page.locator("dialog[data-lightbox]");
  await picture.click();
  await expect(lightbox.locator("img[data-lightbox-image]")).toBeVisible({ timeout: 30_000 });
  await expect(lightbox.locator("[data-lightbox-download]")).toBeVisible();
  await accessible(page);
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
  await expect(picture).toBeFocused();
  await expect(panel.locator(`[data-panel-reader="${name}"]`)).toBeVisible();
  expect(await width(), "a picture never resizes the panel").toBe(before);

  // On a phone the panel is a drawer from the bottom, and the card opens there. Escape goes back to
  // the tab, then closes the drawer, focus back on the card.
  await page.setViewportSize({ width: 390, height: 844 });
  const chatUrl = page.url();
  const drawer = page.locator("dialog[data-chat-drawer]");
  await card.locator("[data-open]").click();
  await expect(drawer.locator(`[data-panel-reader="${name}"]`)).toContainText("North", {
    timeout: 60_000,
  });
  await accessible(page);
  await page.keyboard.press("Escape");
  await expect(drawer.locator("[data-panel-reader]")).toHaveCount(0);
  await expect(drawer.locator('[data-panel-tab="work"]')).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await expect(card.locator("[data-open]")).toBeFocused();
  // The chart opens in the lightbox here too, never leaving the app.
  await picture.click();
  await expect(lightbox.locator("img[data-lightbox-image]")).toBeVisible({ timeout: 30_000 });
  await expect(drawer).toHaveCount(0);
  expect(page.url(), "the picture never leaves the app").toBe(chatUrl);
  await page.keyboard.press("Escape");
  await expect(lightbox).toHaveCount(0);
  // The chat menu's Info opens the drawer at the chat's info; its top dragged down closes it.
  const open = page.locator("#chat-menu");
  await open.click();
  await page.locator('[role="menuitem"][data-item="info"]').click();
  await expect(drawer).toHaveAttribute("data-chat-panel", "info");
  // The drawer has risen before its top is measured.
  await drawer.evaluate((node) => Promise.all(node.getAnimations().map((each) => each.finished)));
  const top = await drawer.locator("[data-drawer-handle]").boundingBox();
  if (!top) throw new Error("The drawer's top is not on screen.");
  await page.mouse.move(top.x + top.width / 2, top.y + top.height / 2);
  await page.mouse.down();
  await page.mouse.move(top.x + top.width / 2, top.y + 420, { steps: 12 });
  await page.mouse.up();
  await expect(drawer).toHaveCount(0);
  await expect(open).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 720 });

  // Opened again, the chat stays at its newest reply once the chart has loaded above its card.
  await openChat(page);
  await expect(reply.locator("img")).toBeVisible({ timeout: 60_000 });
  await expect(card).toBeInViewport();
  await expect(page.locator("#chat-dock > button")).toHaveCount(0);

  await capture("chat-reply-files", async (each) => {
    await openChat(each);
    const last = log(each)
      .locator("article")
      .filter({ has: each.locator(`[data-file="${name}"]`) });
    await expect(last.locator("img")).toBeVisible({ timeout: 60_000 });
    await expect(last.locator(`[data-file="${name}"]`)).toBeInViewport();
  });

  // Only what a reply could hand over is served: Hermes's own files are not.
  const cookies = (await owner.session()).cookies;
  await expect(
    rpc(
      stack,
      "files/deliverable",
      { botId: fixtures.bora, path: join(devHermesHome, "auth.json") },
      cookies,
    ),
  ).rejects.toEqual(new Refused(404, "NOT_FOUND"));

  // A file moved after the reply cannot be downloaded, and the chat says so.
  rmSync(sheet);
  await card.locator("[data-download]").click();
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: name })).toBeVisible();
});

/** A short clip the browser records from a canvas, as WebM bytes. */
async function clipWebm(page: Page): Promise<Buffer> {
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 90;
    const draw = canvas.getContext("2d");
    if (!draw) throw new Error("no 2d canvas");
    const recorder = new MediaRecorder(canvas.captureStream(10), { mimeType: "video/webm" });
    const parts: Blob[] = [];
    recorder.ondataavailable = (event) => parts.push(event.data);
    const done = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    for (let frame = 0; frame < 6; frame++) {
      draw.fillStyle = frame % 2 ? "#4f6bed" : "#30333a";
      draw.fillRect(0, 0, 160, 90);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    recorder.stop();
    await done;
    return [...new Uint8Array(await new Blob(parts).arrayBuffer())];
  });
  return Buffer.from(bytes);
}

test("a video a reply hands over plays under its card once asked, and closes again", async ({
  page,
}) => {
  const dir = join(workingFolder(), "novogent-scratch");
  mkdirSync(dir, { recursive: true });
  const name = `smoke-clip-${randomBytes(3).toString("hex")}.webm`;
  const clip = join(dir, name);
  await settleChat(page, fixtures.bora);
  writeFileSync(clip, await clipWebm(page));
  await say(page, `Send the clip [[scenario: deliver ${clip}]]`);
  const card = log(page).locator(`[data-file="${name}"]`).last();
  await expect(card).toBeVisible({ timeout: 60_000 });
  // A filter's inner locator is read inside each article, so it names the card from there.
  const reply = log(page)
    .locator("article")
    .filter({ has: page.locator(`[data-file="${name}"]`) })
    .last();
  await expect(reply.locator("video"), "nothing is read before the person asks").toHaveCount(0);

  const play = card.locator("[data-play]");
  await play.focus();
  await page.keyboard.press("Enter");
  const video = reply.locator("video[data-video]");
  await expect(video).toBeVisible({ timeout: 30_000 });
  await expect
    .poll(() => video.evaluate((node: HTMLVideoElement) => node.readyState), { timeout: 30_000 })
    .toBeGreaterThan(0);
  await expect(play).toBeFocused();
  await expect(play).toHaveAccessibleName(new RegExp(name.replace(".", "\\.")));
  await accessible(page);

  await page.keyboard.press("Enter");
  await expect(video).toHaveCount(0);
  rmSync(clip);
});

test("a routine the Bot sets up shows as a line in its reply that opens the Bot's routines", async ({
  page,
  capture,
  owner,
  stack,
}) => {
  const cookies = (await owner.session()).cookies;
  const routines = async () =>
    (
      (await rpc(stack, "routines/list", { botId: fixtures.bora }, cookies, 60_000)) as {
        routines: { id: string; name: string }[];
      }
    ).routines;
  const removeMine = async () => {
    for (const routine of await routines())
      if (routine.name.startsWith("Smoke chat routine"))
        await rpc(
          stack,
          "routines/remove",
          { botId: fixtures.bora, routineId: routine.id },
          cookies,
        );
  };
  await removeMine();
  const name = `Smoke chat routine ${randomBytes(3).toString("hex")}`;
  try {
    await settleChat(page, fixtures.bora);
    await say(page, `Every Monday, sum up the week [[scenario: routine ${name}]]`);
    const line = log(page).locator('[data-event="routine"]').filter({ hasText: name });
    await expect(line).toBeVisible({ timeout: 60_000 });
    await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, {
      timeout: 30_000,
    });
    await expect(
      line,
      "the line stays once the stored history replaces the live turn",
    ).toBeVisible();

    await capture("chat-event-routine", async (each) => {
      await openChat(each);
      await expect(
        log(each).locator('[data-event="routine"]').filter({ hasText: name }),
      ).toBeInViewport({ timeout: 60_000 });
    });

    await line.getByRole("link").click();
    await expect(page).toHaveURL(/\/routines$/);
    await expect(page.locator("main li", { hasText: name })).toBeVisible({ timeout: 60_000 });
  } finally {
    await removeMine();
  }
});

test("a reply's callout, footnote, chart and fold render, and the fold and the footnote work by keyboard", async ({
  page,
  capture,
}) => {
  await settleChat(page, fixtures.bora);
  await say(page, "Sum up the spend [[scenario: forms]]");
  const reply = log(page).locator("article").filter({ hasText: "Revenue rose in March" }).last();
  await expect(reply).toBeVisible({ timeout: 60_000 });
  await expect(reply).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });

  await expect(reply.locator('[data-callout="warning"][role="note"]')).toContainText(
    "The rent is due on Friday.",
  );
  await expect(reply.locator('[data-diagram="drawn"] img')).toBeVisible({ timeout: 30_000 });
  const chart = decodeURIComponent(
    (await reply.locator('[data-diagram="drawn"] img').getAttribute("src")) ?? "",
  );
  const slices = [...chart.matchAll(/fill="(#[0-9a-f]{6})"[^>]*class="pieCircle/g)].map(
    (match) => match[1],
  );
  expect(new Set(slices).size, "every slice of the chart has a colour of its own").toBe(3);
  // A Bot's chart is not held to the app's one accent: greys or tones of one hue fail here.
  const hues = slices.map((slice) => hueOf(slice ?? ""));
  expect(hues, "every slice has a hue, not a grey").not.toContain(null);
  for (const [index, hue] of hues.entries())
    for (const other of hues.slice(index + 1)) {
      const apart = Math.abs((hue ?? 0) - (other ?? 0));
      expect(Math.min(apart, 360 - apart), "the slices differ in hue").toBeGreaterThanOrEqual(30);
    }
  // A label's own fill is the last in its style, whichever order its attributes come in.
  const labels = [...chart.matchAll(/<text\b[^>]*>/g)]
    .map((match) => match[0])
    .filter((tag) => tag.includes('class="slice"'))
    .map((tag) => [...tag.matchAll(/fill:\s*(#[0-9a-f]{6})/g)].at(-1)?.[1]);
  expect(labels, "every slice carries its share").toHaveLength(3);
  labels.forEach((label, index) =>
    expect(
      contrast(label ?? "", slices[index] ?? ""),
      `share ${index + 1} reads on its slice`,
    ).toBeGreaterThanOrEqual(3),
  );

  const fold = reply.locator("details");
  const body = fold.getByText("Each invoice once, by the month it was paid.");
  await expect(body).toBeHidden();
  await fold.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(body).toBeVisible();

  const note = reply.getByRole("region").locator("li").first();
  await expect(note).toContainText("Q1 report");
  await reply.locator('[data-note-ref="1"]').focus();
  await page.keyboard.press("Enter");
  await expect(note).toBeFocused();
  await accessible(page);

  await capture("chat-reply-forms", async (each) => {
    await openChat(each);
    await expect(
      log(each).locator("article").filter({ hasText: "Revenue rose in March" }).last(),
    ).toBeInViewport({ timeout: 60_000 });
  });
});

test("a reply's widget cards sit side by side with every word whole, a goal's card reads the goal live, and a line that cannot show is an empty card", async ({
  page,
  owner,
  stack,
  capture,
}) => {
  const { cookies } = await owner.session();
  const title = `Shops ${randomBytes(3).toString("hex")}`;
  const saved = await rpc(
    stack,
    "goals/save",
    { title, target: 24, unit: "shops", sourceFile: null },
    cookies,
  );
  const id = saved && typeof saved === "object" && "id" in saved ? saved.id : null;
  if (typeof id !== "string") throw new Error("goals/save answered without the goal's id");
  const goal = id;
  try {
    await settleChat(page, fixtures.bora);
    await say(page, `Show the month [[scenario: widgets ${goal}]]`);
    const reply = log(page).locator("article").filter({ hasText: "December so far" }).last();
    await expect(reply).toBeVisible({ timeout: 60_000 });
    await expect(reply).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });

    const cards = reply.locator("[data-widgets]").first().locator(":scope > [data-widget]");
    await expect(cards).toHaveCount(9);
    const event = cards.filter({ hasText: "Meet the auditor" });
    await expect(event, "a time in another year says which").toContainText("2031");
    const downloading = page.waitForEvent("download");
    await event.getByRole("button").click();
    const calendar = await downloading;
    expect(calendar.suggestedFilename()).toBe("Meet the auditor.ics");
    const entry = readFileSync(await calendar.path(), "utf8");
    expect(entry, "the time is one instant in every zone").toContain("DTSTART:20310617T120000Z");
    expect(entry).toContain("TRIGGER:-PT30M");
    const tiles = reply.locator("[data-tiles]");
    await expect(tiles, "three plain figures in a run sit in one row of tiles").toHaveCount(1);
    await expect(tiles.locator("[data-widget]")).toHaveCount(3);
    await expect(tiles).toContainText("Unpaid");
    const revenue = cards.filter({ hasText: "Revenue" });
    await expect(revenue).toContainText(/21[.,]430/);
    await expect(revenue.locator("[data-mood]")).toHaveAttribute("data-mood", "good");
    await expect(cards.filter({ hasText: "Model spend" }).locator("[data-mood]")).toHaveAttribute(
      "data-mood",
      "bad",
    );
    await expect(cards.filter({ hasText: "New shops" }).getByRole("meter")).toHaveAttribute(
      "aria-valuenow",
      "67",
    );
    const breakdown = reply.locator('[data-widget="breakdown"]');
    await expect(
      breakdown,
      "the total keeps its currency, and money in a list its cents",
    ).toContainText(/548[.,]50[\s\S]*412[.,]00/);
    const strokes = await breakdown
      .locator("svg circle")
      .evaluateAll((arcs) => arcs.map((arc) => getComputedStyle(arc).stroke));
    expect(new Set(strokes).size, "every share has a colour of its own").toBe(3);
    await expect(reply.locator('[data-widget="ranking"] li').first()).toContainText("ada");
    await expect(reply.locator('[data-widget="budget"]')).toBeVisible();
    await expect(reply.locator('[data-widget="unread"]')).toContainText("Churn");
    await expect(reply, "a person never reads a widget line's markup").not.toContainText(
      "::metric",
    );

    const live = reply.locator('[data-widget="goal"]');
    await expect(live).toContainText(title, { timeout: 30_000 });
    // A card's names and figures are what it says: none may end in an ellipsis, side by side or
    // one under another.
    const clipped = () =>
      reply
        .locator("[data-widget] *")
        .evaluateAll((nodes) =>
          nodes.flatMap((node) =>
            node instanceof HTMLElement &&
            node.childElementCount === 0 &&
            node.scrollWidth > node.clientWidth + 1
              ? [node.textContent ?? ""]
              : [],
          ),
        );
    expect(await clipped(), "every word in two columns is whole").toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await clipped(), "every word on a phone is whole").toEqual([]);
    await page.setViewportSize({ width: 1280, height: 720 });
    await accessible(page);

    await capture("chat-reply-widgets", async (each) => {
      await openChat(each);
      await expect(
        log(each).locator("article").filter({ hasText: "December so far" }).last(),
      ).toBeInViewport({ timeout: 60_000 });
    });

    await live.getByRole("link").click();
    await expect(page, "the card opens its own goal").toHaveURL(
      new RegExp(`/company/goals\\?goal=${goal}$`),
    );
    await expect(page.locator("main")).toContainText(title, { timeout: 60_000 });
  } finally {
    await rpc(stack, "goals/archive", { id: goal }, cookies).catch(() => undefined);
  }
});

test("reading back while a reply streams keeps the reader's place, and Latest brings them back", async ({
  page,
}) => {
  const latest = page.locator("#chat-dock > button");
  const fromEnd = () =>
    log(page).evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
  await settleChat(page, fixtures.bora);
  await say(page, "Tell me everything [[scenario: long]]");
  await expect(log(page).locator(".chat-streaming")).toBeVisible({ timeout: 60_000 });
  await expect(latest).toHaveCount(0);
  await log(page).hover();
  // A trackpad or a smooth wheel moves a few pixels at a time, with words arriving between steps.
  for (let step = 0; step < 20; step += 1) {
    await page.mouse.wheel(0, -30);
    await page.waitForTimeout(60);
  }
  await expect(latest).toBeVisible();
  expect(await fromEnd(), "every small step up counts").toBeGreaterThan(300);
  const place = await log(page).evaluate((el) => el.scrollTop);
  // The reply keeps growing below; the reader is not pulled down to it.
  await page.waitForTimeout(1500);
  expect(await log(page).evaluate((el) => el.scrollTop)).toBe(place);
  expect(await fromEnd()).toBeGreaterThan(80);
  await latest.click();
  await expect(latest).toHaveCount(0);
  await expect.poll(fromEnd).toBeLessThan(80);
  await stop(page).click();
  await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("a finger bringing the chat back near its end leaves it there, and Latest never resizes the chat", async ({
    page,
  }) => {
    const latest = page.locator("#chat-dock > button");
    const measure = () =>
      log(page).evaluate((el) => ({
        fromEnd: el.scrollHeight - el.scrollTop - el.clientHeight,
        height: el.clientHeight,
      }));
    await settleChat(page, fixtures.bora);
    if (await log(page).evaluate((el) => el.scrollHeight < el.clientHeight * 2)) {
      await say(page, "Tell me everything [[scenario: long]]");
      await expect(log(page).locator('article[aria-busy="true"]')).toHaveCount(0, {
        timeout: 60_000,
      });
    }
    const cdp = await page.context().newCDPSession(page);
    // The finger moves slowly and holds still before it lifts, so the chat does not fling on.
    const drag = async (fromY: number, toY: number) => {
      const at = (y: number) => [{ x: 195, y }];
      await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(fromY) });
      for (let step = 1; step <= 15; step += 1) {
        const y = fromY + ((toY - fromY) * step) / 15;
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(y) });
        await page.waitForTimeout(30);
      }
      await page.waitForTimeout(200);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await expect(latest).toHaveCount(0);
    const atEnd = await measure();
    await drag(300, 450);
    await expect(latest).toBeVisible();
    expect((await measure()).height, "Latest showing leaves the chat's height alone").toBe(
      atEnd.height,
    );
    await drag(450, 350);
    await expect(latest).toHaveCount(0);
    await page.waitForTimeout(300);
    const back = await measure();
    expect(back.height).toBe(atEnd.height);
    expect(back.fromEnd, "the chat stays where the finger left it").toBeGreaterThan(10);
    expect(back.fromEnd).toBeLessThan(80);
  });
});

test("a reply sits in its bubble on every width, and from 900 px the composer's ring shows how full the chat is", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await settleChat(page, fixtures.bora);
  const words = `Card check ${randomBytes(3).toString("hex")}`;
  await say(page, words);
  const reply = log(page)
    .locator("article")
    .filter({ hasText: `Fake reply: ${words}` });
  const card = reply.locator("[data-reply-card]").first();
  await expect(card).toBeVisible({ timeout: 60_000 });
  const ground = () => card.evaluate((node) => getComputedStyle(node).backgroundColor);
  expect(await ground(), "the reply has a card").not.toBe("rgba(0, 0, 0, 0)");

  const meter = page.locator("[data-context-meter]");
  await expect(meter).toBeVisible({ timeout: 60_000 });
  await meter.click();
  const popover = page.locator('[data-slot="popover-content"]');
  await expect(popover.locator('[role="meter"]')).toBeVisible();
  await expect(popover.locator("[data-summarize]")).toBeEnabled({ timeout: 60_000 });
  await expect(popover.locator("[data-context-new-topic]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(meter).toBeHidden();
  expect(await ground(), "a phone keeps the reply in its bubble").not.toBe("rgba(0, 0, 0, 0)");
});

test("the side panel's Work tab lists the files the Bot handed over and reads them beside the chat", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const dir = join(workingFolder(), "novogent-scratch");
  mkdirSync(dir, { recursive: true });
  const name = `smoke-work-${randomBytes(3).toString("hex")}.csv`;
  const sheet = join(dir, name);
  writeFileSync(sheet, "region,total\nEast,90\n");
  try {
    await settleChat(page, fixtures.bora);
    await say(page, `Send the sheet [[scenario: deliver ${sheet}]]`);
    await expect(log(page).locator(`[data-file="${name}"]`)).toBeVisible({ timeout: 60_000 });
    const panel = page.locator("aside[data-chat-panel]");
    if (!(await panel.isVisible())) await page.locator('[data-tool="panel"]').click();
    await panel.locator('[data-panel-tab="work"]').click();
    await expect(page.locator('aside[data-chat-panel="work"]')).toBeVisible();
    await expect(
      panel.locator('section[aria-labelledby="work-screen"] > :last-child'),
      "the screen shows, or the way to the Bot's computer",
    ).toBeVisible({ timeout: 60_000 });
    const chatUrl = page.url();
    await panel.locator(`[data-work-file="${name}"]`).click();
    const reader = panel.locator(`[data-panel-reader="${name}"]`);
    await expect(reader, "the file opens inside the panel").toContainText("East", {
      timeout: 60_000,
    });
    expect(page.url(), "the chat stays where it was").toBe(chatUrl);
    await expect(panel.locator("[data-panel-back]")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(reader, "Escape goes back to the list, not out of the panel").toBeHidden();
    await expect(panel.locator(`[data-work-file="${name}"]`)).toBeFocused();

    // The reply's file card opens the same reader; the panel's own link leads to the Files page.
    await log(page).locator(`[data-file="${name}"] [data-open]`).click();
    await expect(reader).toContainText("East", { timeout: 60_000 });
    await panel.locator("[data-panel-full]").click();
    await expect(page).toHaveURL(/\/files\/view\?path=novogent-scratch/);
    await expect(page.locator("main")).toContainText("East", { timeout: 60_000 });
  } finally {
    rmSync(sheet, { force: true });
  }
});

test("the side panel's Files tab walks the Bot's own folder, reads its files beside the chat and its pictures in the lightbox", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const sub = `smoke-files-${randomBytes(3).toString("hex")}`;
  const dir = join(workingFolder(), "bots", fixtures.bora, sub);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "plan.md"), "# Launch plan\n\nShip on Friday.\n");
  try {
    await openChat(page);
    writeFileSync(join(dir, "photo.png"), await chartPng(page));
    const panel = page.locator("aside[data-chat-panel]");
    if (!(await panel.isVisible())) await page.locator('[data-tool="panel"]').click();
    await panel.locator('[data-panel-tab="files"]').click();
    await expect(page.locator('aside[data-chat-panel="files"]')).toBeVisible();
    const folder = panel.locator(`[data-bot-folder="${sub}"]`);
    await folder.click();
    await expect(panel.locator(`[data-bot-files="${sub}"]`)).toBeVisible();
    await expect(
      panel.locator("[data-bot-files-up]"),
      "into a folder, focus on the way back",
    ).toBeFocused();
    await accessible(page);
    const file = panel.locator('[data-bot-file="plan.md"]');
    await file.click();
    const reader = panel.locator('[data-panel-reader="plan.md"]');
    await expect(reader).toContainText("Ship on Friday.", { timeout: 60_000 });
    await page.keyboard.press("Escape");
    await expect(reader).toHaveCount(0);
    await expect(file, "back from the file, focus on its row, the folder kept").toBeFocused();
    const photo = panel.locator('[data-bot-file="photo.png"]');
    await photo.click();
    const lightbox = page.locator("dialog[data-lightbox]");
    await expect(lightbox.locator("img[data-lightbox-image]")).toBeVisible({ timeout: 60_000 });
    await expect(panel.locator("[data-panel-reader]")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(lightbox).toHaveCount(0);
    await expect(photo).toBeFocused();
    await panel.locator("[data-bot-files-up]").click();
    await expect(folder).toBeFocused();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("states the fake model cannot reach are named", async ({ page: _page }, info) => {
  unreached(
    info,
    "chat-summarizing",
    "Hermes summarizes a chat only near the model's context limit, which the fake model never reports",
  );
  unreached(
    info,
    "chat-waiting-limit",
    "a wait for a usage limit needs a provider that answers 429 with a reset time",
  );
  unreached(
    info,
    "chat-event-task",
    "Hermes offers kanban_create only to a profile with the kanban toolset, which the development Bots leave off",
  );
});
