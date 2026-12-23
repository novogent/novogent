import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ElectronApplication } from "@playwright/test";

import { createBot, rpc } from "../../src/account.ts";
import { expect, test, useDevelopmentBots } from "../../src/test.ts";
import {
  desktopLauncher,
  prepareDesktop,
  serveCompanyManifest,
  signInDesktop,
} from "./launcher.ts";
import type { DesktopSession } from "./session.ts";

const fixtures = useDevelopmentBots();

// A company whose window is hidden gives up its page: the main process follows it over the
// company's own session, so its count, its notes and their buttons go on without a renderer.

const REST_AFTER_MS = 2_000;
/** A page rests only once Hermes has told what waits there, which a busy machine takes over a minute for. */
const RESTS_WITHIN_MS = 150_000;
const scratch = mkdtempSync(join(tmpdir(), "novogent-desktop-rest-"));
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

/** Records the notes instead of showing them, and keeps each one to press later. */
const recordNotes = (shell: ElectronApplication) =>
  shell.evaluate(({ Notification }) => {
    const shown: Electron.Notification[] = [];
    Object.assign(globalThis, { restNotes: shown });
    Notification.prototype.show = function show() {
      shown.push(this);
    };
  });

const notes = (shell: ElectronApplication) =>
  shell.evaluate(() =>
    (globalThis as unknown as { restNotes: Electron.Notification[] }).restNotes.map((note) => ({
      title: note.title,
      body: note.body,
      actions: note.actions.map((action) => action.text),
    })),
  );

/** Clicks the note holding `text`, or its button at `action`. */
const press = (shell: ElectronApplication, text: string, action?: number) =>
  shell.evaluate(
    (_electron, wanted) => {
      const note = (globalThis as unknown as { restNotes: Electron.Notification[] }).restNotes.find(
        (each) => each.body.includes(wanted.text),
      );
      if (!note) throw new Error(`No note holds ${wanted.text}`);
      if (wanted.action === undefined) note.emit("click", {});
      else note.emit("action", { actionIndex: wanted.action });
    },
    { text, action },
  );

const pages = (shell: ElectronApplication) =>
  shell.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((window) => window.webContents.getURL()),
  );

test("a hidden company gives up its page and still counts, notifies, answers and opens where it was", async ({
  stack,
  owner,
}, info) => {
  test.setTimeout(600_000);
  const cookies = (await owner.session()).cookies;
  const other = createServer((request, response) => {
    if (serveCompanyManifest(request, response)) return;
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(`<!doctype html><html lang="en"><meta charset="utf-8"><title>North</title>
<h1>North</h1><script>
window.novogentDesktop?.onCompanies((list) => { document.body.dataset.companies = JSON.stringify(list); });
</script></html>`);
  });
  await new Promise<void>((done) => other.listen(0, done));
  const address = other.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  const front = { id: randomUUID(), server: `http://localhost:${address.port}` };
  const company = { id: randomUUID(), server: new URL(stack.web).origin };
  const file = join(scratch, "desktop.json");
  const launch = desktopLauncher(session, scratch);
  const switches = [`--novogent-rest-after=${REST_AFTER_MS}`];
  const stored = (): { id: string; follow?: { seen: Record<string, number> } }[] =>
    JSON.parse(readFileSync(file, "utf8")).companies;
  let bot: string | null = null;

  try {
    writeFileSync(file, JSON.stringify({ companies: [company], language: "en" }));
    app = await launch(scratch, "en", switches);
    const first = await app.firstWindow();
    await signInDesktop(app, first, stack, cookies);
    await expect(first.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    // Ada's chat is read, so its next reply counts; the count is taken once it stops moving.
    await first.locator(`a[href="/bots/${fixtures.ada}"]`).first().click();
    await expect(first.locator("#composer")).toBeVisible({ timeout: 60_000 });
    const badge = () => app?.evaluate(({ app }) => app.getBadgeCount());
    let counted = await badge();
    await expect(async () => {
      const was = counted;
      await first.waitForTimeout(5_000);
      counted = await badge();
      expect(counted).toBe(was);
    }).toPass({ timeout: 60_000 });
    await app.close();

    // An app from before this feature kept no read marks: the page loads once, hands them over and
    // closes, without ever showing.
    writeFileSync(
      file,
      JSON.stringify({ companies: [front, company], front: front.id, language: "en" }),
    );
    app = await launch(scratch, "en", switches);
    const shell = app;
    await recordNotes(shell);
    await expect.poll(() => stored()[1]?.follow?.seen, { timeout: RESTS_WITHIN_MS }).toBeTruthy();
    await expect
      .poll(() => pages(shell), { timeout: RESTS_WITHIN_MS })
      .toEqual([`${front.server}/`]);
    const [north] = shell.windows();
    if (!north) throw new Error("The company in front has no window");
    const listed = async () =>
      (
        JSON.parse((await north.locator("body").getAttribute("data-companies")) ?? "[]") as {
          id: string;
          waiting: number;
          hue: number | null;
        }[]
      ).find((each) => each.id === company.id);
    await expect.poll(async () => (await listed())?.hue).toEqual(expect.any(Number));
    await expect
      .poll(async () => (await listed())?.waiting, {
        message: "the count is the one the page itself showed",
        timeout: 30_000,
      })
      .toBe(counted);
    const before = counted ?? 0;

    const tag = `Rest ${Date.now().toString(36)}`;
    await rpc(stack, "bots/send", { botId: fixtures.ada, text: tag }, cookies);
    await expect
      .poll(async () => (await notes(shell)).filter((note) => note.body.includes(tag)), {
        timeout: 90_000,
      })
      .toHaveLength(1);
    await expect
      .poll(async () => (await listed())?.waiting, { message: "the reply counts" })
      .toBeGreaterThan(before);

    // An escalation's note answers from its button, with no page of the company open.
    const name = `Arbiter ${Date.now().toString(36)}`;
    bot = await createBot(
      stack,
      {
        profileName: name.toLowerCase().replace(" ", "-"),
        name,
        hue: 200,
        role: "",
        soul: "",
      },
      cookies,
    );
    const title = `Rest decision ${Date.now().toString(36)}?`;
    await rpc(
      stack,
      "bots/send",
      { botId: bot, text: `[[scenario: escalate ${title}|30]]` },
      cookies,
    );
    await expect
      .poll(async () => (await notes(shell)).find((note) => note.body.includes(title)), {
        timeout: 120_000,
      })
      .toMatchObject({ actions: ["Renew for a year", "Move to a cheaper host"] });
    expect(await pages(shell), "still no page of the company").toEqual([`${front.server}/`]);
    await press(shell, title, 1);
    await expect
      .poll(
        async () => {
          const found = await rpc(stack, "company/decisions", { query: title, limit: 5 }, cookies);
          return (found as { decisions: { choice: string | null }[] }).decisions[0]?.choice;
        },
        { timeout: 30_000 },
      )
      .toBe("2");
    expect(await pages(shell), "the answer needed no page").toEqual([`${front.server}/`]);
    await info.attach("processes at rest", {
      body: JSON.stringify(
        await shell.evaluate(({ app }) =>
          app.getAppMetrics().map(({ type, memory }) => ({ type, kb: memory.workingSetSize })),
        ),
      ),
      contentType: "application/json",
    });

    // A click on the reply's note opens the company in a window, at that chat.
    const opening = shell.waitForEvent("window");
    await press(shell, tag);
    const back = await opening;
    await back.waitForURL(`${company.server}/bots/${fixtures.ada}`, { timeout: 60_000 });
    await expect(back.locator("#composer")).toBeVisible({ timeout: 60_000 });

    // Files waiting to be sent keep the page of a hidden window; without them it closes.
    await back
      .locator('input[type="file"]')
      .first()
      .setInputFiles({ name: "note.txt", mimeType: "text/plain", buffer: Buffer.from("kept") });
    const bring = (id: string) =>
      shell.evaluate(({ Menu }, wanted) => {
        const items = (Menu.getApplicationMenu()?.items ?? []).flatMap(
          (item) => item.submenu?.items ?? [],
        );
        items.find((item) => item.id === `company:${wanted}`)?.click();
      }, id);
    const hide = () =>
      shell.evaluate(({ BrowserWindow }, origin) => {
        BrowserWindow.getAllWindows()
          .find((window) => window.webContents.getURL().startsWith(`${origin}/`))
          ?.close();
      }, company.server);
    await bring(front.id);
    await hide();
    await north.waitForTimeout(REST_AFTER_MS * 3);
    expect(await pages(shell), "a page holding unsent files stays").toHaveLength(2);
    await back.reload();
    await expect(back.locator("#composer")).toBeAttached({ timeout: 60_000 });
    await expect
      .poll(() => pages(shell), { timeout: RESTS_WITHIN_MS })
      .toEqual([`${front.server}/`]);

    const again = shell.waitForEvent("window");
    await bring(company.id);
    await (await again).waitForURL(`${company.server}/bots/${fixtures.ada}`, { timeout: 60_000 });
    await bring(front.id);
    await expect.poll(() => JSON.parse(readFileSync(file, "utf8")).front).toBe(front.id);
    await app.close();

    // With the marks kept, the next start never loads the company's page.
    app = await launch(scratch, "en", switches);
    await app.firstWindow();
    const urls: string[] = [];
    app.on("window", (page) => urls.push(page.url()));
    const [only] = app.windows();
    await expect
      .poll(async () => (await only?.locator("body").getAttribute("data-companies")) ?? "", {
        timeout: 60_000,
      })
      .toMatch(new RegExp(`"id":"${company.id}"[^}]*"hue":\\d+`));
    expect(app.windows()).toHaveLength(1);
    expect(urls).toEqual([]);
  } finally {
    if (bot)
      await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
    other.close();
  }
});
