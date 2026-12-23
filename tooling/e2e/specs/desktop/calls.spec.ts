import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ElectronApplication } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { callRequests } from "../../src/calls.ts";
import { expect, test } from "../../src/test.ts";
import {
  desktopLauncher,
  prepareDesktop,
  serveCompanyManifest,
  signInDesktop,
} from "./launcher.ts";
import type { DesktopSession } from "./session.ts";

// A company whose page rests still rings: the main process hears the call over the company's live
// stream and shows it as a native note with Answer and Decline. The spec makes its own Bot, so
// no message of another run rings.

const RESTS_WITHIN_MS = 150_000;
const scratch = mkdtempSync(join(tmpdir(), "novogent-desktop-calls-"));
let session: DesktopSession;
let app: ElectronApplication | null = null;

test.beforeAll(async () => {
  session = await prepareDesktop();
});
test.afterAll(async () => {
  await app?.close().catch(() => undefined);
  await session?.stop();
  rmSync(scratch, { recursive: true, force: true });
});

type Recorded = { callNotes: { note: Electron.Notification; open: boolean }[] };

/** Records the notes instead of showing them, and which of them the app closed. */
const recordNotes = (shell: ElectronApplication) =>
  shell.evaluate(({ Notification }) => {
    const callNotes: Recorded["callNotes"] = [];
    Object.assign(globalThis, { callNotes });
    Notification.prototype.show = function show() {
      callNotes.push({ note: this, open: true });
    };
    Notification.prototype.close = function close() {
      const shown = callNotes.find(({ note }) => note === this);
      if (shown) shown.open = false;
    };
  });

/** The notes with buttons about `text`, a ringing call each. */
const ringing = (shell: ElectronApplication, text: string) =>
  shell.evaluate(
    (_electron, wanted) =>
      (globalThis as unknown as Recorded).callNotes
        .filter(({ note }) => note.body.includes(wanted) && note.actions.length > 0)
        .map(({ note, open }) => ({
          title: note.title,
          actions: note.actions.map((action) => action.text),
          open,
        })),
    text,
  );

const pressAction = (shell: ElectronApplication, text: string, actionIndex: number) =>
  shell.evaluate(
    (_electron, wanted) => {
      const shown = (globalThis as unknown as Recorded).callNotes.find(
        ({ note }) => note.body.includes(wanted.text) && note.actions.length > 0,
      );
      if (!shown) throw new Error(`No call says ${wanted.text}`);
      shown.note.emit("action", { actionIndex: wanted.actionIndex });
    },
    { text, actionIndex },
  );

test("a resting company rings as a native note: held back by a setting, declined, and answered into the call", async ({
  stack,
  owner,
}) => {
  test.setTimeout(600_000);
  const { cookies } = await owner.session();
  const other = createServer((request, response) => {
    if (serveCompanyManifest(request, response)) return;
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end('<!doctype html><html lang="en"><title>North</title><h1>North</h1></html>');
  });
  await new Promise<void>((done) => other.listen(0, done));
  const address = other.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  const front = { id: randomUUID(), server: `http://localhost:${address.port}` };
  const company = { id: randomUUID(), server: new URL(stack.web).origin };
  const file = join(scratch, "desktop.json");
  const launch = desktopLauncher(session, scratch);
  const run = Date.now().toString(36);
  const botId = await createBot(
    stack,
    { profileName: `rings-${run}`, name: `Rings ${run}`, hue: 220, role: "", soul: "" },
    cookies,
  );
  const requestCall = callRequests(stack, botId, cookies);
  /** The owner's message has the Bot call them; returns the words the call shows. */
  const askForCall = async (matter: string) => {
    const reason = `The ${matter} is done ${run}.`;
    await requestCall({ because: "asked", matter: `${matter} ${run}`, reason });
    return reason;
  };

  try {
    writeFileSync(file, JSON.stringify({ companies: [company], language: "en" }));
    app = await launch(scratch, "en");
    const first = await app.firstWindow();
    await signInDesktop(app, first, stack, cookies);
    await expect(first.locator(`a[href="/bots/${botId}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await app.close();

    writeFileSync(
      file,
      JSON.stringify({ companies: [front, company], front: front.id, language: "en" }),
    );
    app = await launch(scratch, "en", ["--novogent-rest-after=2000"]);
    const shell = app;
    await recordNotes(shell);
    const pages = () =>
      shell.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().map((window) => window.webContents.getURL()),
      );
    await expect
      .poll(() => JSON.parse(readFileSync(file, "utf8")).companies[1]?.follow?.seen, {
        timeout: RESTS_WITHIN_MS,
      })
      .toBeTruthy();
    await expect.poll(pages, { timeout: RESTS_WITHIN_MS }).toEqual([`${front.server}/`]);

    // Calls are off: the reason comes as an ordinary note, without buttons.
    await rpc(stack, "notifications/update", { calls: { on: false } }, cookies);
    const held = await askForCall("count");
    await expect
      .poll(
        () =>
          shell.evaluate(
            (_electron, wanted) =>
              (globalThis as unknown as Recorded).callNotes.some(({ note }) =>
                note.body.startsWith(`Wanted to call you: ${wanted}`),
              ),
            held,
          ),
        { timeout: 120_000 },
      )
      .toBe(true);
    expect(await ringing(shell, held)).toEqual([]);

    await rpc(stack, "notifications/update", { calls: { on: true } }, cookies);
    const declined = await askForCall("report");
    await expect
      .poll(() => ringing(shell, declined), { timeout: 120_000 })
      .toMatchObject([{ actions: ["Answer", "Decline"], open: true }]);
    await pressAction(shell, declined, 1);
    await expect.poll(async () => (await ringing(shell, declined))[0]?.open).toBe(false);
    expect(await pages(), "declining needs no page").toEqual([`${front.server}/`]);

    const answered = await askForCall("backup");
    await expect
      .poll(() => ringing(shell, answered), { timeout: 120_000 })
      .toMatchObject([{ open: true }]);
    const opening = shell.waitForEvent("window");
    await pressAction(shell, answered, 0);
    const page = await opening;
    await page.waitForURL(new RegExp(`^${company.server}/bots/`), { timeout: 60_000 });
    await expect(page.locator("dialog[data-phase]")).toBeVisible({ timeout: 60_000 });
    expect(new URL(page.url()).hash, "a reload does not answer again").toBe("");
  } finally {
    await rpc(stack, "notifications/update", { calls: { on: false } }, cookies).catch(
      () => undefined,
    );
    await rpc(stack, "botAdmin/delete", { botId }, cookies, 300_000).catch(() => undefined);
    other.close();
  }
});
