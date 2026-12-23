import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import type { Page, Route } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { workingFolder } from "../../src/files.ts";
import { devHermesHome } from "../../src/paths.ts";
import { expect, test } from "../../src/test.ts";

// A reply that changed a file is read and put back from under it, live and read back from the
// history (whose rows keep no difference, so there the reply's snapshot alone offers it), on a Bot
// this run makes:
// Novogent turns file snapshots on for every Bot it makes and its plugin makes the working folder
// the one Hermes snapshots, so the rewrite of a file in the Bot's own folder is snapshotted by the
// development Hermes, and the difference and the restores are Hermes's own. Only the states a real
// run cannot reach on demand (snapshots off, a chat another app holds) are answered here.

const tag = randomBytes(3).toString("hex");
const profileName = `keeper-${tag}`;
let testBotId: string;
let NOTES: string;
let notes: string;
const BEFORE = `Notes kept by ${profileName}`;
const AFTER = "Rewritten by the edit scenario.";
const MINE = "Edited by hand.";

const LIST = /\/rpc\/checkpoints\/list/;
const RESTORE = /\/rpc\/checkpoints\/restore$/;

test.describe.configure({ timeout: 900_000 });

const answer = (route: Route, json: unknown) =>
  route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ json }) });

const log = (page: Page) => page.getByRole("log");
const card = (page: Page) => log(page).locator("[data-changes]");
const review = (page: Page) => log(page).locator('[data-restore="open"]');
const sheet = (page: Page) => page.getByRole("dialog");
const fileOf = (page: Page) => sheet(page).locator(`[data-restore-file="${NOTES}"]`);

/** The Bot's snapshots with the files each one added, for the message of a failed comparison. */
function snapshots(): string {
  const store = join(devHermesHome, "profiles", profileName, "checkpoints", "store");
  const args = ["--git-dir", store, "log", "--all", "--name-status", "--format=%h %cI %s"];
  return execFileSync("git", args, { encoding: "utf8" }).slice(0, 4000);
}

/** Opens the chat as its history reads back, and the restore of the reply that rewrote the notes. */
async function openChanges(page: Page): Promise<void> {
  await page.goto(`/bots/${testBotId}`);
  await expect(review(page)).toHaveCount(1, { timeout: 60_000 });
  await review(page).click();
  await expect(fileOf(page)).toBeVisible({ timeout: 30_000 });
}

/** Asks the Bot to rewrite the notes, which the fake model's edit scenario does. */
async function tidy(page: Page): Promise<void> {
  await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
  await page.locator("#composer").fill(`Tidy the notes [[scenario: edit ${NOTES}]]`);
  await page.locator("#composer").press("Enter");
}

test.beforeAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  testBotId = await createBot(
    stack,
    { profileName, name: `Keeper ${tag}`, hue: 200, role: "", soul: "" },
    cookies,
  );
  NOTES = `bots/${testBotId}/notes.md`;
  notes = join(workingFolder(), NOTES);
  mkdirSync(dirname(notes), { recursive: true });
  writeFileSync(notes, `${BEFORE}\n`);
});

test.afterAll(async ({ stack, owner }) => {
  const { cookies } = await owner.session();
  await rpc(stack, "botAdmin/delete", { botId: testBotId }, cookies, 300_000).catch(
    () => undefined,
  );
  if (notes) rmSync(dirname(notes), { recursive: true, force: true });
});

test("a reply's file changes are read and put back from its card, and the chat records who did it", async ({
  page,
  capture,
}) => {
  await page.goto(`/bots/${testBotId}`);
  expect(readFileSync(notes, "utf8"), "the notes stand before the reply").toBe(`${BEFORE}\n`);
  await tidy(page);
  await expect(card(page), "the reply's write shows as a change card").toBeVisible({
    timeout: 120_000,
  });
  await expect(
    card(page).locator('[data-restore="open"]'),
    "the finished reply's card offers its restore",
  ).toBeVisible({ timeout: 60_000 });

  // The difference is Hermes's: the line the snapshot holds, and the one the reply wrote.
  await openChanges(page);
  await expect(fileOf(page), `the snapshots:\n${snapshots()}`).toContainText(BEFORE);
  await expect(fileOf(page)).toContainText(AFTER);
  await capture("restore-difference", async (each) => {
    await openChanges(each);
  });

  // A state a run cannot reach on demand: another app holds the chat while every file goes back.
  await capture("restore-refused", async (each) => {
    await each.route(RESTORE, (route) =>
      answer(route, { ok: false, reason: "held", detail: null }),
    );
    await openChanges(each);
    await sheet(each).locator('[data-restore="all"]').click();
    await expect(sheet(each).locator('[data-restore-refused="held"]')).toBeVisible();
  });

  // One file goes back from the keyboard, and the chat records it for everyone.
  await fileOf(page).getByRole("button").focus();
  await page.keyboard.press("Enter");
  await expect(sheet(page)).toBeHidden({ timeout: 30_000 });
  expect(readFileSync(notes, "utf8"), "the file is as the snapshot held it").toBe(`${BEFORE}\n`);
  await expect(log(page).locator("[data-restore-line]")).toContainText(NOTES);
  await capture("restore-recorded", async (each) => {
    await each.goto(`/bots/${testBotId}`);
    await expect(each.getByRole("log").locator("[data-restore-line]")).toHaveCount(1, {
      timeout: 60_000,
    });
  });

  // Every file: the notes a person edited by hand since stay, and the reply leaves the chat as
  // Hermes rewinds it, while both records stay.
  writeFileSync(notes, `${MINE}\n`);
  await openChanges(page);
  await expect(fileOf(page)).toContainText(MINE);
  await sheet(page).locator('[data-restore="all"]').click();
  await expect(sheet(page)).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText(/1 file someone edited by hand stayed/)).toBeVisible();
  await expect(log(page).locator("[data-restore-line]")).toHaveCount(2, { timeout: 30_000 });
  await expect(
    log(page).getByText(`I rewrote ${NOTES}.`),
    "the rewound reply leaves the chat",
  ).toHaveCount(0, { timeout: 30_000 });
  await expect(review(page)).toHaveCount(0);
  expect(readFileSync(notes, "utf8"), "the hand edit stays").toBe(`${MINE}\n`);

  // Snapshots off: a reply's change card says its changes cannot be restored from here.
  await capture("restore-off", async (each) => {
    await each.route(LIST, (route) => answer(route, { enabled: false, checkpoints: [] }));
    await each.goto(`/bots/${testBotId}`);
    await tidy(each);
    await expect(card(each).locator('[data-restore="unavailable"]')).toBeVisible({
      timeout: 120_000,
    });
  });
});
