import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import { Refused, rpc } from "../../src/account.ts";
import { describeViolations, scanAccessibility } from "../../src/accessibility.ts";
import {
  csvWithRows,
  docxWithParagraphs,
  pdfWithPages,
  pptxWithSlides,
  sha256Of,
  uploadThroughDrops,
  workingFolder,
  writeRandomFile,
  xlsxWithSheets,
} from "../../src/files.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";

const fixtures = useDevelopmentBots();

// The working folder on the development Hermes: Hermes's managed-files routes list it and read its
// files, Novogent's Hermes plugin moves, trashes, searches, keeps the resumable upload and reads the
// history. A 300 MB file goes up through two dropped connections and lands whole; a PDF opens page
// by page and a CSV of 100,000 rows scrolls in a window; a person searches, makes a folder,
// renames, moves, deletes and undoes; nothing outside the folder is reachable; a project kept in
// git shows a file's history; a file a Bot handed over in its chat shows in the list of what Bots
// handed over; a file handed over twice keeps both versions, and the first goes back into use;
// each Bot's own folder is a place, filtered by kind and date, shown as a grid and
// previewed beside the list from 1280 px; comments on words and pages of files go to a Bot in one
// message; a workbook, a Word document, a web page, a drawing and JSON open in their readers; and
// slides are drawn, or show the text of each where the computer has no LibreOffice.
// Elements are found by id, name and data attributes, never by translated text.

test.describe.configure({ mode: "serial", timeout: 300_000 });

const tag = randomBytes(3).toString("hex");
const FOLDER = `smoke-files-${tag}`;
let here: string;
const scratch = mkdtempSync(join(tmpdir(), "novogent-smoke-files-"));
const PDF = `report-${tag}.pdf`;
const CSV = `rows-${tag}.csv`;
const NOTES = `notes-${tag}.txt`;
const EDIT = `edit-${tag}.txt`;
const RENAMED = `renamed-${tag}.txt`;
const BIG = `big-${tag}.bin`;
const ROWS = 100_000;
// What the Bot ada saved in its own folder; names sort in the order the preview steps through.
let botDir: string;
const DOC = `brief-${tag}.docx`;
const DATA = `data-${tag}.json`;
const DRAWING = `drawing-${tag}.svg`;
const OLD = `old-${tag}.txt`;
const PAGE = `page-${tag}.html`;
const SHEET = `sheet-${tag}.xlsx`;
const SLIDES = `slides-${tag}.pptx`;
const NOTE = `note-${tag}.md`;
const OFFER = `offer-${tag}.md`;
const LONG = `long-${tag}.md`;

const entry = (page: Page, path: string) => page.locator(`[data-entry="${path}"]`);
const toast = (page: Page) => page.locator("[data-sonner-toast]");
const dialog = (page: Page) => page.getByRole("dialog");

async function openMenu(page: Page, path: string, action: string): Promise<void> {
  await page.locator(`[data-entry-menu="${path}"]`).click();
  await page.locator(`[role="menuitem"][data-action="${action}"]`).click();
}

/** Picks an entry through its round mark, as a person presses it. */
async function pickEntry(page: Page, path: string): Promise<void> {
  await page.locator(`label:has([data-pick="${path}"])`).click();
  await expect(page.locator(`[data-pick="${path}"]`)).toBeChecked();
}

/** Opens a Bot's own folder from a phone's overview: the Bots' tile, then the Bot's folder. */
async function openBotPlace(page: Page, bot: string): Promise<void> {
  await page.locator('a[data-place="bots"]').click({ timeout: 60_000 });
  await entry(page, `bots/${bot}`).locator("a").click({ timeout: 60_000 });
  await expect(page).toHaveURL((url) => url.searchParams.get("path") === `bots/${bot}`);
}

async function openFolder(page: Page, path: string): Promise<void> {
  await page.goto(`/files?path=${encodeURIComponent(path)}`);
  await expect(page.locator("#files-list, #files-empty").first()).toBeVisible({ timeout: 60_000 });
}

test.beforeAll(() => {
  here = join(workingFolder(), FOLDER);
  botDir = join(workingFolder(), "bots", fixtures.ada, `smoke-files-${tag}`);
  mkdirSync(join(here, "project"), { recursive: true });
  writeFileSync(join(here, PDF), pdfWithPages(3));
  writeFileSync(join(here, CSV), csvWithRows(ROWS));
  writeFileSync(join(here, NOTES), "Notes for the launch.\n");
  writeFileSync(join(here, EDIT), "First line\n");
  // A project kept in its own repository inside the working folder.
  const project = join(here, "project");
  const git = ["-C", project, "-c", "user.name=Ada", "-c", "user.email=ada@example.invalid"];
  execFileSync("git", ["init", "-q", project]);
  writeFileSync(join(project, "README.md"), "# Launch\n");
  execFileSync("git", [...git, "add", "README.md"]);
  execFileSync("git", [...git, "commit", "-qm", "Start the launch notes"]);
  writeFileSync(join(project, "README.md"), "# Launch\n\nShip on Monday.\n");
  execFileSync("git", [...git, "commit", "-qam", "Set the launch day"]);
  // A link inside the folder to a file outside it.
  writeFileSync(join(scratch, "secret.txt"), "outside the working folder\n");
  symlinkSync(join(scratch, "secret.txt"), join(here, "outside.txt"));
});

test.afterAll(() => {
  rmSync(here, { recursive: true, force: true });
  if (botDir) rmSync(botDir, { recursive: true, force: true });
  rmSync(scratch, { recursive: true, force: true });
});

test("a 300 MB file uploads from the browser through dropped connections and lands whole in its folder", async ({
  page,
  capture,
}) => {
  const source = join(scratch, BIG);
  const size = 300 * 1024 * 1024;
  const hash = writeRandomFile(source, size);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator('#tab-bar a[href="/board"]').click();
  await page.locator('[data-work-switch] a[href="/files"]').click();
  await expect(page.locator('[data-work-switch] a[href="/files"]')).toHaveAttribute(
    "aria-current",
    "page",
  );
  await entry(page, FOLDER).locator("a").click();
  await expect(entry(page, `${FOLDER}/${PDF}`)).toBeVisible({ timeout: 60_000 });

  await uploadThroughDrops(page, source, BIG);
  await expect(entry(page, `${FOLDER}/${BIG}`)).toBeVisible({ timeout: 30_000 });
  expect(statSync(join(here, BIG)).size).toBe(size);
  expect(await sha256Of(join(here, BIG)), "the uploaded file holds the same bytes").toBe(hash);

  await capture("files", async (each) => {
    await openFolder(each, FOLDER);
    await expect(entry(each, `${FOLDER}/${BIG}`)).toBeVisible();
  });
  await capture("files-home", async (each) => {
    await each.goto("/files");
    await expect(entry(each, FOLDER)).toBeVisible({ timeout: 60_000 });
  });
});

test("a PDF opens page by page and a CSV of 100,000 rows scrolls in a window", async ({
  page,
  capture,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFolder(page, FOLDER);
  await entry(page, `${FOLDER}/${PDF}`).locator("a").click();
  await expect(page).toHaveURL(/\/files\/view\?/);
  const canvas = page.locator("canvas[data-pdf-page]");
  await expect(canvas).toHaveAttribute("data-pdf-page", "1", { timeout: 60_000 });
  const inked = () =>
    canvas.evaluate((element: HTMLCanvasElement) => {
      const context = element.getContext("2d");
      if (!context || element.width === 0) return 0;
      const { data } = context.getImageData(0, 0, element.width, element.height);
      let dark = 0;
      for (let at = 0; at < data.length; at += 4) if ((data[at] ?? 255) < 128) dark += 1;
      return dark;
    });
  await expect
    .poll(inked, { message: "the first page is drawn", timeout: 30_000 })
    .toBeGreaterThan(100);
  await page.locator("[data-pdf-next]").click();
  await expect(canvas).toHaveAttribute("data-pdf-page", "2");
  await expect(page.locator("p[aria-live]")).toHaveText(/2\D+3/);
  await expect.poll(inked, { message: "the second page is drawn" }).toBeGreaterThan(100);
  await capture("file-pdf", async (each) => {
    await each.goto(`/files/view?path=${encodeURIComponent(`${FOLDER}/${PDF}`)}`);
    await expect(each.locator('canvas[data-pdf-page="1"]')).toBeVisible({ timeout: 60_000 });
  });

  await page.locator("[data-back]").click();
  await entry(page, `${FOLDER}/${CSV}`).locator("a").click();
  const table = page.locator("[data-csv]");
  await expect(table).toBeVisible({ timeout: 60_000 });
  await expect(table).toHaveAttribute("aria-rowcount", String(ROWS + 1));
  // Scrolled from top to bottom one step a frame: few rows are ever drawn, and frames keep coming.
  const run = await table.evaluate(async (element) => {
    const gaps: number[] = [];
    let drawn = 0;
    let last = performance.now();
    const step = element.scrollHeight / 120;
    for (let frame = 0; frame < 120; frame += 1) {
      element.scrollTop += step;
      await new Promise((done) => requestAnimationFrame(done));
      const now = performance.now();
      gaps.push(now - last);
      last = now;
      drawn = Math.max(drawn, element.querySelectorAll("[data-csv-row]").length);
    }
    gaps.sort((a, b) => a - b);
    return { drawn, p95: gaps[Math.floor(gaps.length * 0.95)] ?? 0, max: gaps.at(-1) ?? 0 };
  });
  info.annotations.push({
    type: "csv-scroll",
    description: `${run.drawn} rows drawn at most; frame gap p95 ${run.p95.toFixed(1)} ms, max ${run.max.toFixed(1)} ms`,
  });
  expect(run.drawn, "only the rows in view are drawn").toBeLessThan(100);
  expect(run.p95, "frames keep coming while it scrolls").toBeLessThan(50);
  await table.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(page.locator(`[data-csv-row="${ROWS - 1}"]`)).toBeVisible();
  await capture("file-csv", async (each) => {
    await each.goto(`/files/view?path=${encodeURIComponent(`${FOLDER}/${CSV}`)}`);
    await expect(each.locator("[data-csv]")).toBeVisible({ timeout: 60_000 });
  });
});

test("search, a new folder, rename, move, delete and its undo, and nothing outside the folder", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openFolder(page, FOLDER);

  // A new folder, then the same name again, which the folder already has.
  await page.locator('[data-action="new-folder"]').click();
  await dialog(page).locator("[data-name-field]").fill("archive");
  await dialog(page).locator('button[type="submit"]').click();
  await expect(entry(page, `${FOLDER}/archive`)).toBeVisible();
  await expect(toast(page).last()).toBeVisible();
  await page.locator('[data-action="new-folder"]').click();
  await dialog(page).locator("[data-name-field]").fill("archive");
  await dialog(page).locator('button[type="submit"]').click();
  await expect(dialog(page).locator("[data-name-field]")).toHaveAttribute("aria-invalid", "true");
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);

  // Search by name: every word of the query is in the name.
  await page.locator("#files-search").fill(`notes ${tag}`);
  await expect(page.locator(`#files-found [data-entry="${FOLDER}/${NOTES}"]`)).toBeVisible({
    timeout: 60_000,
  });
  await capture("files-search", async (each) => {
    await openFolder(each, FOLDER);
    await each.locator("#files-search").fill(`notes ${tag}`);
    await expect(each.locator("#files-found")).toBeVisible({ timeout: 60_000 });
  });
  await page.locator("#files-search").fill("");

  // Rename, then move into the new folder.
  await openMenu(page, `${FOLDER}/${NOTES}`, "rename");
  await dialog(page).locator("[data-name-field]").fill(RENAMED);
  await dialog(page).locator('button[type="submit"]').click();
  await expect(entry(page, `${FOLDER}/${RENAMED}`)).toBeVisible();
  expect(existsSync(join(here, RENAMED))).toBe(true);
  await openMenu(page, `${FOLDER}/${RENAMED}`, "move");
  await dialog(page).locator(`[data-move-into="${FOLDER}/archive"]`).click();
  await dialog(page).locator("[data-move-here] button").click();
  await expect(entry(page, `${FOLDER}/${RENAMED}`)).toHaveCount(0);
  expect(existsSync(join(here, "archive", RENAMED))).toBe(true);

  // Delete, then undo it from its toast.
  await entry(page, `${FOLDER}/archive`).locator("a").click();
  const moved = `${FOLDER}/archive/${RENAMED}`;
  await expect(entry(page, moved)).toBeVisible({ timeout: 30_000 });
  await openMenu(page, moved, "delete");
  await expect(entry(page, moved)).toHaveCount(0);
  expect(existsSync(join(here, "archive", RENAMED))).toBe(false);
  // Sonner stacks every toast; only the delete toast carries an action.
  await page.locator("[data-sonner-toast] button[data-action]").click({ timeout: 10_000 });
  await expect(entry(page, moved)).toBeVisible();
  expect(existsSync(join(here, "archive", RENAMED))).toBe(true);

  // States a person meets: an empty folder, a folder gone, a file gone, a folder unreadable.
  mkdirSync(join(here, "empty"));
  await capture("files-empty", async (each) => {
    await each.goto(`/files?path=${encodeURIComponent(`${FOLDER}/empty`)}`);
    await expect(each.locator("#files-empty")).toBeVisible({ timeout: 60_000 });
  });
  await capture("files-missing", async (each) => {
    await each.goto(`/files?path=${encodeURIComponent(`${FOLDER}/nothing-here`)}`);
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 60_000 });
  });
  await capture("file-missing", async (each) => {
    await each.goto(`/files/view?path=${encodeURIComponent(`${FOLDER}/nothing.txt`)}`);
    await expect(each.locator("main")).toContainText(/\S/, { timeout: 60_000 });
    await expect(each.locator('main a[href="/files"]')).toBeVisible();
  });
  await capture("files-error", async (each) => {
    await each.route(/\/rpc\/files\/list/, (route) =>
      route.fulfill({ status: 500, contentType: "application/json", body: "{}" }),
    );
    await each.goto("/files");
    await expect(each.locator('main [role="alert"]')).toBeVisible({ timeout: 60_000 });
  });

  // Nothing outside the working folder: not by "..", not by an absolute path, not through a link.
  const { cookies } = await owner.session();
  const raw = (path: string, signedIn = true) =>
    fetch(`${stack.server}/files/raw?path=${encodeURIComponent(path)}`, {
      headers: signedIn
        ? { cookie: cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; ") }
        : {},
    });
  expect((await raw(`${FOLDER}/${PDF}`)).status).toBe(200);
  expect((await raw(`${FOLDER}/${PDF}`, false)).status).toBe(401);
  expect((await raw("../../etc/hostname")).status).toBe(400);
  expect((await raw("/etc/hostname")).status).toBe(400);
  const linked = await raw(`${FOLDER}/outside.txt`);
  expect(linked.status).toBe(403);
  expect(await linked.text()).not.toContain("outside the working folder");
  for (const [path, input] of [
    ["files/list", { path: "../.." }],
    ["files/move", { from: `${FOLDER}/${PDF}`, to: "../escaped.pdf" }],
    ["files/remove", { path: "/etc/hostname" }],
    ["files/makeFolder", { parent: FOLDER, name: "../up" }],
  ] as const) {
    const refused = await rpc(stack, path, input, cookies).then(
      () => null,
      (error: unknown) => error,
    );
    expect(refused, `${path} refuses a path outside the folder`).toBeInstanceOf(Refused);
  }
  expect(existsSync(join(workingFolder(), "escaped.pdf"))).toBe(false);
});

test("a text file is edited in place, saved, undone, refused over another's change and found by its words", async ({
  page,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const view = `/files/view?path=${encodeURIComponent(`${FOLDER}/${EDIT}`)}`;
  const onDisk = () => readFileSync(join(here, EDIT), "utf8");
  await page.goto(view);
  await expect(page.locator("[data-text]")).toBeVisible({ timeout: 60_000 });

  await page.locator('[data-action="edit"]').click();
  await expect(page.locator("#file-editor")).toHaveValue("First line\n", { timeout: 30_000 });
  await page.locator("#file-editor").fill(`First line\nLaunch day ${tag}\n`);
  await page.locator('[data-action="save"]').click();
  await expect(page.locator("[data-text]")).toContainText(`Launch day ${tag}`, { timeout: 30_000 });
  expect(onDisk()).toBe(`First line\nLaunch day ${tag}\n`);
  await toast(page).last().locator("[data-button]").click();
  await expect.poll(onDisk, { timeout: 30_000 }).toBe("First line\n");

  // The file changes while a person reads it: the new words show without a reload.
  writeFileSync(join(here, EDIT), `First line\nWritten meanwhile ${tag}\n`);
  await expect(page.locator("[data-text]")).toContainText(`Written meanwhile ${tag}`, {
    timeout: 30_000,
  });
  await expect(page.locator('[data-file-version="updated"]')).toBeVisible();
  writeFileSync(join(here, EDIT), "First line\n");
  await expect(page.locator("[data-text]")).not.toContainText("meanwhile", { timeout: 30_000 });

  // Someone else saves while the editor is open: the typed text stays, both ways are offered, a
  // save is refused and the new text loads.
  await page.locator('[data-action="edit"]').click();
  await expect(page.locator("#file-editor")).toHaveValue("First line\n", { timeout: 30_000 });
  await page.locator("#file-editor").fill("Mine\n");
  writeFileSync(join(here, EDIT), `Other writer ${tag}\n`);
  const editing = page.locator('[data-file-version="editing"]');
  await expect(editing.locator('[data-action="show-newer"]')).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#file-editor")).toHaveValue("Mine\n");
  await editing.locator('[data-action="keep-mine"]').click();
  await expect(editing).toHaveCount(0);
  await page.locator('[data-action="save"]').click();
  await expect(page.locator('[role="alert"]')).toBeVisible({ timeout: 30_000 });
  expect(onDisk()).toBe(`Other writer ${tag}\n`);
  await page.locator('[data-action="reload"]').click();
  await expect(page.locator("#file-editor")).toHaveValue(`Other writer ${tag}\n`, {
    timeout: 30_000,
  });
  await capture("file-edit", async (each) => {
    await each.goto(view);
    await each.locator('[data-action="edit"]').click();
    await expect(each.locator("#file-editor")).toBeVisible({ timeout: 30_000 });
  });

  // Search inside files finds the line with every word.
  await openFolder(page, FOLDER);
  await page.locator("#files-search").fill(`writer other ${tag}`);
  await page.locator('label:has(> input[type="radio"][value="inside"])').click();
  await expect(
    page.locator(`#files-found [data-entry="${FOLDER}/${EDIT}"] [data-match]`),
  ).toBeVisible({ timeout: 60_000 });
});

test("a file's history shows in a project kept in git, and the list shows what Bots handed over", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/files/view?path=${encodeURIComponent(`${FOLDER}/project/README.md`)}`);
  await expect(page.locator("[data-markdown]")).toBeVisible({ timeout: 60_000 });
  await page.locator('[data-action="history"]').click();
  await expect(page.locator("#file-history [data-commit]")).toHaveCount(2, { timeout: 30_000 });
  await capture("file-history", async (each) => {
    await each.goto(`/files/view?path=${encodeURIComponent(`${FOLDER}/project/README.md`)}`);
    await each.locator('[data-action="history"]').click();
    await expect(each.locator("#file-history [data-commit]").first()).toBeVisible({
      timeout: 30_000,
    });
  });
  await page.goto(`/files/view?path=${encodeURIComponent(`${FOLDER}/${CSV}`)}`);
  await page.locator('[data-action="history"]').click();
  await expect(page.locator("#file-history")).toContainText(/\S/, { timeout: 30_000 });
  await expect(page.locator("#file-history [data-commit]")).toHaveCount(0);

  // bora hands the PDF over in its Bot Chat (the fake model's deliver scenario).
  const { cookies } = await owner.session();
  await rpc(stack, "bots/stop", { botId: fixtures.bora }, cookies);
  await rpc(
    stack,
    "bots/send",
    { botId: fixtures.bora, text: `[[scenario: deliver ${join(here, PDF)}]]` },
    cookies,
  );
  await expect
    .poll(
      async () => {
        const handed = await rpc(stack, "files/handedOver", undefined, cookies, 60_000);
        return JSON.stringify(handed).includes(PDF);
      },
      { timeout: 120_000 },
    )
    .toBe(true);
  await page.goto("/files");
  await page.locator('main a[data-place="handed-over"]').click();
  const card = page.locator(`#handed-over [data-handed="${PDF}"]`).first();
  await expect(card).toBeVisible({ timeout: 60_000 });
  const saved = page.waitForEvent("download");
  await card.locator("[data-download]").click();
  expect((await saved).suggestedFilename()).toBe(PDF);
  await capture("handed-over", async (each) => {
    await each.goto("/files/handed-over");
    await expect(each.locator(`#handed-over [data-handed="${PDF}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
  });
});

test("a file handed over twice keeps both versions: the first goes back into use, and deleting them leaves the file", async ({
  page,
  stack,
  owner,
  capture,
}) => {
  const { cookies } = await owner.session();
  const path = join(here, OFFER);
  const kept = async () => {
    const { files } = (await rpc(stack, "files/handedOver", undefined, cookies, 60_000)) as {
      files: { name: string; versions?: { count: number } }[];
    };
    return files.find((file) => file.name === OFFER)?.versions?.count ?? 0;
  };
  const handOver = async (words: string, count: number) => {
    writeFileSync(path, words);
    await rpc(
      stack,
      "bots/send",
      { botId: fixtures.bora, text: `[[scenario: deliver ${path}]]` },
      cookies,
    );
    await expect.poll(kept, { timeout: 120_000 }).toBe(count);
  };
  await rpc(stack, "bots/stop", { botId: fixtures.bora }, cookies);
  await handOver("# Offer\n\nTen chairs for 900.\n", 1);
  await handOver("# Offer\n\nTen chairs for 1200.\n", 2);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/files/handed-over");
  await page.locator(`[data-handed="${OFFER}"] [data-versions="2"]`).click();
  const versions = page.locator("[data-version]");
  const words = page.locator("[data-markdown]");
  await expect(versions).toHaveCount(2, { timeout: 60_000 });
  await expect(words).toContainText("1200");
  await expect(page.locator('[data-action="use-version"]')).toHaveCount(0);
  const address = page.url();
  await capture("file-versions", async (each) => {
    await each.goto(address);
    await expect(each.locator("[data-markdown]")).toBeVisible({ timeout: 60_000 });
  });

  await versions.last().locator("button").click();
  await expect(words).toContainText("900");
  await page.locator('[data-action="use-version"]').click();
  await expect(versions).toHaveCount(3, { timeout: 30_000 });
  await expect(words).toContainText("900");
  expect(readFileSync(path, "utf8")).toContain("900");

  await page.locator('[data-action="file-options"]').click();
  await page.locator('[data-action="forget-versions"]').click();
  await page.locator('[data-action="forget-versions-confirm"]').click();
  await expect(page).toHaveURL(/\/files\/handed-over$/);
  await page.goto(address);
  await expect(page.locator("#handed-missing")).toBeVisible({ timeout: 60_000 });
  expect(readFileSync(path, "utf8")).toContain("900");
});

test("comments on words and on a PDF's page go to the Bot in one message, which says what changed since", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const words = `comment-${tag}.txt`;
  const pages = `comment-${tag}.pdf`;
  const inBot = `bots/${fixtures.ada}/smoke-comments-${tag}`;
  const local = join(workingFolder(), inBot);
  mkdirSync(local, { recursive: true });
  writeFileSync(join(local, words), "Ship on Monday.\nTell the shop first.\n");
  writeFileSync(join(local, pages), pdfWithPages(3));
  const note = page.locator("[data-draft-kept]");

  await page.goto(`/files/view?path=${encodeURIComponent(`${inBot}/${words}`)}`);
  const text = page.locator("pre[data-text]");
  await expect(text).toBeVisible({ timeout: 60_000 });
  await text.evaluate((element) => {
    const run = element.firstChild;
    if (!run) throw new Error("no words to select");
    const range = document.createRange();
    range.setStart(run, 8);
    range.setEnd(run, 14);
    document.getSelection()?.removeAllRanges();
    document.getSelection()?.addRange(range);
  });
  await page.locator('[data-action="comment-selection"]').click();
  await expect(note).toBeFocused();
  await note.fill(`Make it Friday ${tag}`);
  await page.locator("[data-quote-done]").click();
  await expect(page.locator('[data-comments-waiting="1"]')).toBeVisible();
  const found = await scanAccessibility(page);
  expect(found, describeViolations(found)).toEqual([]);

  await page.goto(`/files/view?path=${encodeURIComponent(`${inBot}/${pages}`)}`);
  await expect(page.locator('canvas[data-pdf-page="1"]')).toBeVisible({ timeout: 60_000 });
  await page.locator("[data-pdf-next]").click();
  await expect(page.locator('canvas[data-pdf-page="2"]')).toBeVisible();
  await page.locator('[data-action="comment"]').click();
  await note.fill(`Larger title ${tag}`);
  await page.locator("[data-quote-done]").click();

  writeFileSync(join(local, words), "A new first line.\nShip on Monday.\n");
  await page.locator('[data-action="to-message"]').click();
  await expect(page.locator("[data-quote-chip]")).toHaveCount(2, { timeout: 60_000 });
  const sending = page.waitForRequest((request) => request.url().endsWith("/rpc/bots/send"));
  await page.locator('form:has(#composer) button[type="submit"]').click();
  const sent = (await sending).postData() ?? "";
  expect(sent).toContain(`${inBot}/${words}\`, line 1.`);
  expect(sent).toContain("> Monday");
  expect(sent.split("The file has changed since then"), "only the first file changed").toHaveLength(
    2,
  );
  expect(sent).toContain(`${inBot}/${pages}\`, page 2 of 3.`);
  await expect(page.locator("[data-quote-chip]")).toHaveCount(0);

  const mine = page.locator('[data-role="user"]').filter({ hasText: `Larger title ${tag}` });
  await expect(mine.locator("[data-sent-mark]")).toHaveCount(2, { timeout: 60_000 });
  await mine.locator('[data-sent-mark="2"] button').click();
  await expect(page.locator('canvas[data-pdf-page="2"]')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-sent-pin="2"]')).toBeVisible();
  rmSync(local, { recursive: true, force: true });
});

test("a Bot's own folder, filters by kind and date, the grid, the preview and a reader for each kind", async ({
  page,
  capture,
}) => {
  const place = `bots/${fixtures.ada}`;
  const BOT_PATH = `${place}/smoke-files-${tag}`;
  mkdirSync(botDir, { recursive: true });
  writeFileSync(
    join(botDir, SHEET),
    xlsxWithSheets({
      Budget: [
        ["Item", "Cost"],
        ["Rent", 1200.5],
      ],
      Second: [["Name"], [`Ada ${tag}`]],
    }),
  );
  writeFileSync(join(botDir, SLIDES), pptxWithSlides([[`Launch ${tag}`], ["Ship on Monday."]]));
  writeFileSync(join(botDir, DOC), docxWithParagraphs([`Launch brief ${tag}`, "Ship on Monday."]));
  writeFileSync(
    join(botDir, PAGE),
    `<!doctype html><html><body><p id="out">static</p><script>document.getElementById("out").textContent = "ran ${tag}";</script></body></html>`,
  );
  writeFileSync(
    join(botDir, DRAWING),
    '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="18"/></svg>',
  );
  writeFileSync(join(botDir, DATA), JSON.stringify({ name: `Ada ${tag}`, items: [1, 2] }));
  writeFileSync(join(botDir, OLD), "From last year.\n");
  writeFileSync(
    join(botDir, NOTE),
    `---\ntitle: "Launch note ${tag}"\nstatus: draft\n---\n\n# Launch\n\nShip on Monday.\n`,
  );
  writeFileSync(
    join(botDir, LONG),
    Array.from({ length: 160 }, (_, index) => `Line ${index + 1} of a long note.\n`).join("\n"),
  );
  const longAgo = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
  utimesSync(join(botDir, OLD), longAgo, longAgo);
  const file = (name: string) => `${BOT_PATH}/${name}`;

  // The Bot's place, then a kind and a date that list every file under it.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/files");
  await openBotPlace(page, fixtures.ada);
  await expect(
    page.locator(`[aria-current="page"][data-crumb="${place}"]`),
    "the place shown ends the path under the title",
  ).toBeVisible();
  await expect(entry(page, BOT_PATH)).toBeVisible({ timeout: 60_000 });
  await capture("files-bot", async (each) => {
    await each.goto(`/files?path=${encodeURIComponent(place)}`);
    await expect(entry(each, BOT_PATH)).toBeVisible({ timeout: 60_000 });
  });
  await page.locator('[data-filter="kind"]').click();
  await page.locator('[role="menuitemradio"][data-option="sheet"]').click();
  await expect(entry(page, file(SHEET))).toBeVisible({ timeout: 60_000 });
  await expect(entry(page, file(DOC))).toHaveCount(0);
  await page.locator('[data-filter="kind"]').click();
  await page.locator('[role="menuitemradio"][data-option="any"]').click();
  await page.locator('[data-filter="when"]').click();
  await page.locator('[role="menuitemradio"][data-option="week"]').click();
  await expect(entry(page, file(DATA))).toBeVisible({ timeout: 60_000 });
  await expect(entry(page, file(OLD))).toHaveCount(0);
  await capture("files-filtered", async (each) => {
    await each.goto(`/files?path=${encodeURIComponent(place)}&kind=sheet`);
    await expect(entry(each, file(SHEET))).toBeVisible({ timeout: 60_000 });
  });
  await page.locator('[data-action="clear-filters"]').click();
  await expect(entry(page, BOT_PATH)).toBeVisible({ timeout: 60_000 });
  await expect(entry(page, file(DATA))).toHaveCount(0);

  // The grid, kept on this device, and back to the list.
  await page.locator('label:has(> input[type="radio"][value="grid"])').click();
  await expect(page.locator('#files-list[data-view="grid"]')).toBeVisible();
  await entry(page, BOT_PATH).locator("a").click();
  await expect(entry(page, file(DRAWING))).toBeVisible({ timeout: 60_000 });
  await capture("files-grid", async (each) => {
    await each.goto(`/files?path=${encodeURIComponent(BOT_PATH)}`);
    await each.locator('label:has(> input[type="radio"][value="grid"])').click();
    await expect(entry(each, file(DRAWING))).toBeVisible({ timeout: 60_000 });
  });
  await page.locator('label:has(> input[type="radio"][value="list"])').click();
  await expect(page.locator('#files-list[data-view="list"]')).toBeVisible();

  // Each kind in its reader.
  const view = (name: string) => page.goto(`/files/view?path=${encodeURIComponent(file(name))}`);
  await view(SHEET);
  await expect(page.locator('[data-sheet-row="0"]')).toContainText("Rent", { timeout: 60_000 });
  await page.locator('[data-xlsx-sheet="Second"]').click();
  await expect(page.locator('[data-sheet-row="0"]')).toContainText(`Ada ${tag}`);
  await view(DOC);
  await expect(page.frameLocator("iframe[data-docx]").locator("body")).toContainText(
    `Launch brief ${tag}`,
    { timeout: 60_000 },
  );
  await view(PAGE);
  await expect(page.frameLocator("iframe[data-html]").locator("#out")).toHaveText(`ran ${tag}`, {
    timeout: 60_000,
  });
  await view(DRAWING);
  // A picture written into the page has no address a person could open the drawing's script at.
  await expect(page.locator("[data-image]")).toHaveAttribute("src", /^data:image\/svg\+xml/, {
    timeout: 60_000,
  });
  await expect
    .poll(
      () => page.locator("[data-image]").evaluate((image: HTMLImageElement) => image.naturalWidth),
      { timeout: 60_000 },
    )
    .toBeGreaterThan(0);
  // Slides: their text stands in where no program draws them, and an owner can set that up there.
  await view(SLIDES);
  const slides = page.locator('[data-slides="ready"], [data-slides="words"]');
  await expect(slides).toBeVisible({ timeout: 150_000 });
  if ((await slides.getAttribute("data-slides")) === "words") {
    await expect(page.locator("[data-slide-words] > li")).toHaveCount(2);
    await expect(page.locator("[data-slide-words]")).toContainText(`Launch ${tag}`);
    const setUp = page.locator('[data-action="set-up-documents"]');
    if (await setUp.count()) {
      await setUp.click();
      await expect(page.locator("dialog[open]")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog[open]")).toHaveCount(0);
    }
  } else await expect(page.locator("[data-slide-strip] [data-slide]")).toHaveCount(2);
  // Front matter reads as the facts it names, never as a rule and a heading.
  await view(NOTE);
  await expect(page.locator("[data-front-matter]")).toContainText(`Launch note ${tag}`, {
    timeout: 60_000,
  });
  const note = page.locator("[data-markdown]");
  await expect(note.getByRole("heading", { name: "Launch", exact: true })).toBeVisible();
  await expect(note.getByRole("heading", { name: /status/ })).toHaveCount(0);
  await expect(note.locator("hr")).toHaveCount(0);
  await view(DATA);
  await expect(page.locator("[data-code]")).toContainText(`"name": "Ada ${tag}"`, {
    timeout: 60_000,
  });
  await expect(page.locator('[data-action="new-tab"]')).toHaveAttribute(
    "href",
    /\/files\/raw\?path=/,
  );
  await page.locator('[data-sibling="next"]').click();
  await expect(page).toHaveURL(new RegExp(encodeURIComponent(DRAWING)));
  // The next file took the place of the one this tab opened on, so Back goes up to the folder.
  await page.locator("[data-back]").click();
  await expect(page).toHaveURL(
    (url) => url.pathname === "/files" && url.searchParams.get("path") === BOT_PATH,
  );
  for (const [state, name, ready] of [
    ["file-xlsx", SHEET, '[data-sheet-row="0"]'],
    ["file-docx", DOC, "iframe[data-docx]"],
    ["file-json", DATA, "[data-code]"],
  ] as const)
    await capture(state, async (each) => {
      await each.goto(`/files/view?path=${encodeURIComponent(file(name))}`);
      await expect(each.locator(ready)).toBeVisible({ timeout: 60_000 });
    });

  // From 1280 px a file opens beside the list; the arrows step through it and Escape closes it.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/files?path=${encodeURIComponent(BOT_PATH)}`);
  await entry(page, file(DATA)).locator("a").click();
  const pane = page.locator("[data-preview-pane]");
  await expect(pane).toHaveAttribute("data-preview-pane", file(DATA));
  await expect(page).toHaveURL(/\/files\?/);
  await expect(pane.locator("[data-code]")).toBeVisible({ timeout: 60_000 });
  const widthOf = async () => (await pane.boundingBox())?.width ?? 0;
  expect(await widthOf(), "the preview opens at its usual 380 px").toBeGreaterThan(370);
  await page.keyboard.press("ArrowDown");
  await expect(pane).toHaveAttribute("data-preview-pane", file(DRAWING));
  await page.keyboard.press("Escape");
  await expect(pane).toHaveCount(0);
  await expect(entry(page, file(DRAWING)).locator("a")).toBeFocused();

  // Its start edge sizes it, by keys as by a pointer; the width stays on this device, and a
  // double-click gives back the usual one.
  await entry(page, file(DRAWING)).locator("a").click();
  await pane.locator("[data-resizer]").focus();
  await page.keyboard.press("Home");
  await expect.poll(widthOf).toBeLessThan(340);
  await page.keyboard.press("Escape");
  await expect(pane).toHaveCount(0);
  await entry(page, file(DATA)).locator("a").click();
  await expect(pane).toHaveAttribute("data-preview-pane", file(DATA));
  await expect.poll(widthOf, { message: "the width set before holds" }).toBeLessThan(340);
  await pane.locator("[data-resizer]").dblclick();
  await expect.poll(widthOf).toBeGreaterThan(370);

  // A long file scrolled to its end hands the wheel on to the page, so what lies under shows. The
  // preview stands the island's height beside the list, so the window is short enough for the
  // folder's list to run past it.
  await page.setViewportSize({ width: 1280, height: 560 });
  await entry(page, file(LONG)).locator("a").click();
  await expect(pane.locator("[data-markdown]")).toContainText("Line 160", { timeout: 60_000 });
  const card = page.locator("[data-pane]");
  await card.evaluate((element) => element.scrollTo(0, 0));
  await pane.evaluate((element) => {
    const inner = element.querySelector<HTMLElement>(":scope > div:last-child");
    inner?.scrollTo(0, inner.scrollHeight);
  });
  const box = await pane.boundingBox();
  await page.mouse.move((box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + 200);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => card.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
});

test("a file manager: picked entries move and delete at once with one undo, a drag moves an entry onto a folder, and files dropped on a folder upload into it", async ({
  page,
}) => {
  const box = `${FOLDER}/manager`;
  const inbox = `${box}/inbox`;
  const local = join(here, "manager");
  mkdirSync(join(local, "inbox"), { recursive: true });
  for (const name of ["a.txt", "b.txt", "c.txt"]) writeFileSync(join(local, name), `${name}\n`);
  await page.setViewportSize({ width: 1280, height: 900 });
  await openFolder(page, box);

  // On a wide page the places stand in a pane beside the list, the Bots' folders among them.
  const pane = page.locator("[data-folder-pane]");
  await expect(pane).toBeVisible();
  const adaRow = pane.locator(`[data-pane-place="bots/${fixtures.ada}"]`);
  const folded = pane.locator('[data-pane-place="more-bots"]');
  await expect(adaRow.or(folded).first()).toBeVisible({ timeout: 60_000 });
  if (!(await adaRow.isVisible())) await folded.click();
  await expect(adaRow).toBeVisible();
  await expect(pane.locator(`[data-pane-place="${FOLDER}"]`)).toBeVisible();

  // Two picked move into a folder at once.
  await pickEntry(page, `${box}/a.txt`);
  await pickEntry(page, `${box}/b.txt`);
  await expect(page.locator("[data-selection-bar]")).toBeVisible();
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    const found = await scanAccessibility(page);
    expect(found, describeViolations(found)).toEqual([]);
  }
  await page.locator('[data-action="move-picked"]').click();
  await dialog(page).locator(`[data-move-into="${inbox}"]`).click();
  await dialog(page).locator("[data-move-here] button").click();
  await expect(entry(page, `${box}/a.txt`)).toHaveCount(0);
  await expect(page.locator("[data-selection-bar]")).toHaveCount(0);
  expect(existsSync(join(local, "inbox", "a.txt"))).toBe(true);
  expect(existsSync(join(local, "inbox", "b.txt"))).toBe(true);

  // A drag moves an entry onto a folder of the list.
  await entry(page, `${box}/c.txt`).locator("a").dragTo(entry(page, inbox));
  await expect(entry(page, `${box}/c.txt`)).toHaveCount(0);
  expect(existsSync(join(local, "inbox", "c.txt"))).toBe(true);

  // Files from the computer dropped on a folder upload into that folder, not the one shown.
  const files = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["dropped\n"], "dropped.txt", { type: "text/plain" }));
    return transfer;
  });
  await entry(page, inbox).dispatchEvent("dragover", { dataTransfer: files });
  await entry(page, inbox).dispatchEvent("drop", { dataTransfer: files });
  await expect(page.locator('[data-upload="dropped.txt"]')).toHaveAttribute("data-state", "done", {
    timeout: 60_000,
  });
  expect(existsSync(join(local, "inbox", "dropped.txt"))).toBe(true);
  expect(existsSync(join(local, "dropped.txt"))).toBe(false);

  // The folder comes down as one zip, and unpacks beside itself under a free name.
  writeFileSync(join(local, "inbox", "çizelge.txt"), "Ağustos\n");
  await openFolder(page, box);
  const zipped = page.waitForEvent("download");
  await openMenu(page, inbox, "download");
  const zip = await zipped;
  expect(zip.suggestedFilename()).toBe("inbox.zip");
  await zip.saveAs(join(local, "inbox.zip"));
  await openFolder(page, box);
  await openMenu(page, `${box}/inbox.zip`, "unpack");
  await expect(entry(page, `${box}/inbox (2)`)).toBeVisible({ timeout: 60_000 });
  expect(readFileSync(join(local, "inbox (2)", "çizelge.txt"), "utf8")).toBe("Ağustos\n");
  expect(readdirSync(join(local, "inbox (2)")).sort()).toEqual(
    readdirSync(join(local, "inbox")).sort(),
  );
  rmSync(join(local, "inbox", "çizelge.txt"));
  await expect(toast(page)).toHaveCount(0, { timeout: 30_000 });

  // Everything picked goes at once, and one undo brings all of it back.
  await openFolder(page, inbox);
  await pickEntry(page, `${inbox}/a.txt`);
  await page.locator("label:has([data-pick-all])").click();
  await page.locator('[data-action="delete-picked"]').click();
  await expect(page.locator("#files-empty")).toBeVisible({ timeout: 30_000 });
  expect(existsSync(join(local, "inbox", "c.txt"))).toBe(false);
  await page.locator("[data-sonner-toast] button[data-action]").click({ timeout: 10_000 });
  for (const name of ["a.txt", "b.txt", "c.txt", "dropped.txt"])
    await expect(entry(page, `${inbox}/${name}`)).toBeVisible({ timeout: 30_000 });
});
