import { randomUUID } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer as createHttpServer } from "node:http";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import type { ElectronApplication, Page, TestInfo } from "@playwright/test";

import {
  createBot,
  answerDesktopCode,
  createInvitationToken,
  newCredentials,
  policyNow,
  restorePolicy,
  signUp,
  rpc,
  Refused,
} from "../../src/account.ts";
import AxeBuilder from "@axe-core/playwright";

import {
  type AccessibilityViolation,
  describeViolations,
  scanAtRest,
  violationsOf,
  wcagTags,
} from "../../src/accessibility.ts";
import { evidenceRun, STAMP_KEYWORD, unreached } from "../../src/capture.ts";
import { expectWritten, createdChat } from "../../src/chat.ts";
import { choose, selectNamed } from "../../src/controls.ts";
import { countLiveCalls } from "../../src/live-socket.ts";
import { checkModelHomes, checkBotPlacement } from "../../src/model-homes.ts";
import { openNamesakes } from "../../src/roster.ts";
import { pageMicrophone, receivedVoiceBytes } from "../../src/fake-mic.ts";
import { sha256Of, uploadThroughDrops, workingFolder, writeRandomFile } from "../../src/files.ts";
import { giveFakeVoice } from "../../src/fake-voice.ts";
import {
  newNotesKey,
  NOTES_CONNECTION,
  NOTES_KEY,
  notesConnectionSeen,
  sha256Text,
  storedNotesKeyHash,
} from "../../src/notes-connection.ts";
import { cacheDir, devHermesHome } from "../../src/paths.ts";
import { evidenceStamp, stampPng } from "../../src/stamp.ts";
import { useDevelopmentBots, expect, test } from "../../src/test.ts";
import type { DesktopSession } from "./session.ts";
import {
  appDir,
  desktopLauncher,
  opened,
  prepareDesktop,
  serveCompanyManifest,
  signInDesktop,
} from "./launcher.ts";

const fixtures = useDevelopmentBots();

// The desktop app (apps/desktop) against the smoke stack's web app: the address page, the
// window keeping to the company's Novogent, the bridge to the page, the tray, the badge, the
// notes, quick chat, `novogent://` links, both languages and both themes. On Linux the app runs
// on a headless compositor whose stand-in desktop services record what it sends (session.ts).

const ONE_PIXEL_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
/** A company's logo as its page reports it to the shell. */
const LOGO = `data:image/png;base64,${ONE_PIXEL_PNG}`;
/** `--ng-frame`, the ground of a workspace's window and of the buttons on it. */
const FRAME = "#111114";
const widths = [1280, 768, 390] as const;
const HEIGHT = 760;

type Language = "en" | "tr";
type Theme = "light" | "dark";

/** What the preload exposes, as far as this spec looks. */
declare global {
  interface Window {
    novogentSetup?: object;
    novogentDesktop?: {
      readonly platform: string;
      setAttention(attention: unknown): void;
      notify(note: unknown): void;
      setLanguage(language: string): void;
      setTheme(theme: "light" | "dark"): void;
      openInBrowser(path: string): void;
      showMenu(at: unknown): void;
      onOpen(listener: (request: unknown) => void): () => void;
      onWake(
        listener: (event: { reason: "shown"; awayMs: number } | { reason: "resumed" }) => void,
      ): () => void;
    };
  }
}

let session: DesktopSession;
let launch: ReturnType<typeof desktopLauncher>;
const scratch: string[] = [];
/**
 * Every launch's XDG config folder: links to this computer's own entries, so GTK, fonts and
 * settings read as they do for the person, beside an autostart folder of its own, where a Linux
 * run writes its entry. Elsewhere the system keeps login items itself; the spec leaves them alone.
 */
const configHome = mkdtempSync(join(tmpdir(), "novogent-desktop-e2e-config-"));
scratch.push(configHome);
const ownConfig = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
if (existsSync(ownConfig)) {
  for (const name of readdirSync(ownConfig)) {
    if (name !== "autostart") symlinkSync(join(ownConfig, name), join(configHome, name));
  }
}
const autostartEntry = join(configHome, "autostart", "novogent-dev.desktop");
const ownsAutostart = process.platform === "linux";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  session = await prepareDesktop();
  launch = desktopLauncher(session, configHome);
});

test.afterAll(async () => {
  await session?.stop();
  for (const directory of scratch) rmSync(directory, { recursive: true, force: true });
});

function userDataDir(settings?: object): string {
  const directory = mkdtempSync(join(tmpdir(), "novogent-desktop-e2e-"));
  scratch.push(directory);
  if (settings) writeFileSync(join(directory, "desktop.json"), JSON.stringify(settings));
  return directory;
}

const trayPanelShown = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().some(
      (window) =>
        window.webContents.getURL().startsWith("novogent-shell://tray") && window.isVisible(),
    ),
  );

/** Opens the menu bar's panel on a Mac by the event a click on the icon sends (launcher.ts). */
async function openTrayPanel(app: ElectronApplication): Promise<Page> {
  await app.evaluate(() => {
    (globalThis as { novogentTray?: Electron.Tray }).novogentTray?.emit("click");
  });
  await expect.poll(() => trayPanelShown(app)).toBe(true);
  const panel = app.windows().find((page) => page.url().startsWith("novogent-shell://tray"));
  if (!panel) throw new Error("The panel has no page");
  return panel;
}

/** Exercise the shell's close and reopen path. Closing the last window quits Linux. */
async function hideCompany(app: ElectronApplication, page: Page) {
  const handle = await app.browserWindow(page);
  const visible = () => handle.evaluate((window) => window.isVisible());
  const shown = await handle.evaluateHandle((window) => {
    const reasons: string[] = [];
    window.once("show", () => {
      reasons.push(new Error().stack?.split("\n").slice(1, 7).join("\n") ?? "shown");
    });
    return reasons;
  });
  await expect.poll(visible).toBe(true);
  if (process.platform === "linux") await handle.evaluate((window) => window.hide());
  else await handle.evaluate((window) => window.close());
  await expect.poll(visible).toBe(false);
  return async () => {
    expect(await visible(), (await shown.jsonValue()).join("\n")).toBe(false);
    await shown.dispose();
    await app.evaluate(({ app }) => app.emit("activate"));
    await expect.poll(visible).toBe(true);
    await handle.dispose();
  };
}

const setTheme = (app: ElectronApplication, theme: Theme) =>
  app.evaluate(({ nativeTheme }, next) => {
    nativeTheme.themeSource = next;
  }, theme);

/**
 * The title bar the page draws under the window's own buttons: the overlay's height, who draws
 * the row (`data-titlebar`), whether it moves the window, whether every row of it reaches the
 * buttons' bottom, so nothing under it slides beneath them, and whether its controls stay clear
 * of the buttons and keep their clicks.
 */
const titleBar = (page: Page) =>
  page.evaluate(() => {
    const overlay = (
      navigator as Navigator & {
        windowControlsOverlay?: { visible: boolean; getTitlebarAreaRect(): DOMRect };
      }
    ).windowControlsOverlay;
    const area = overlay?.getTitlebarAreaRect();
    const region = (element: Element | null) =>
      element ? getComputedStyle(element).getPropertyValue("-webkit-app-region") : null;
    const rows = [...document.querySelectorAll(".title-bar")]
      .map((element) => element.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.top < (area?.height ?? 0));
    const controls = [...document.querySelectorAll(".title-bar :is(a, button)")];
    const boxes = controls
      .map((element) => element.getBoundingClientRect())
      .filter((box) => box.width > 0 && box.top < (area?.height ?? 0));
    return {
      visible: overlay?.visible ?? false,
      height: area?.height ?? 0,
      mode: document.documentElement.dataset.titlebar ?? null,
      dragged: region(document.querySelector(".title-bar")),
      rowsReach: area ? rows.every((box) => box.bottom >= area.y + area.height - 0.5) : false,
      controlsKeepClear: area
        ? boxes.every((box) => box.left >= area.x && box.right <= area.x + area.width)
        : false,
      controlsClick: controls.every((element) => region(element) === "no-drag"),
    };
  });

/**
 * Where the window's buttons sit at the row's start (a Mac), the island reaches the window's top:
 * whether the frame says so, and whether the island's top rows move the window while their
 * controls keep their clicks.
 */
const islandTop = (page: Page) =>
  page.evaluate(() => {
    const area = (
      navigator as Navigator & {
        windowControlsOverlay?: { getTitlebarAreaRect(): DOMRect };
      }
    ).windowControlsOverlay?.getTitlebarAreaRect();
    const region = (element: Element) =>
      getComputedStyle(element).getPropertyValue("-webkit-app-region");
    const rows = [...document.querySelectorAll('[class~="island-top:title-bar"]')].filter(
      (element) => element.getBoundingClientRect().width > 0,
    );
    return {
      leading: (area?.x ?? 0) > 0,
      frame: document.querySelector("[data-island-top]") !== null,
      rows: rows.length,
      dragged: rows.every((row) => region(row) === "drag"),
      controlsClick: rows
        .flatMap((row) => [...row.querySelectorAll("a, button")])
        .every((control) => region(control) === "no-drag"),
    };
  });

const menuLabels = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.map((item) => item.label) ?? []);

async function resize(app: ElectronApplication, page: Page, width: number): Promise<void> {
  // Each company has a window of its own: the one showing `page`, else the first. A compositor
  // can answer a window it has just mapped with its own size, so the request repeats until it holds.
  await expect
    .poll(
      async () => {
        await app.evaluate(
          ({ BrowserWindow }, { size, url }) => {
            const windows = BrowserWindow.getAllWindows();
            const shown =
              windows.find((window) => window.webContents.getURL() === url) ?? windows[0];
            shown?.setContentSize(size, 760);
          },
          { size: width, url: page.url() },
        );
        return page.evaluate(() => window.innerWidth);
      },
      { timeout: 10_000, intervals: [100, 250, 500] },
    )
    .toBe(width);
}

/**
 * Checks a state in both themes and scans it. An ordinary run does so at the narrowest of the
 * widths only; an evidence run covers every width and writes a stamped screenshot and sidecar
 * under `.cache/smoke/evidence/desktop/<state>/`.
 */
async function shoot(
  app: ElectronApplication,
  page: Page,
  info: TestInfo,
  state: string,
  language: Language,
  options: { scan?: boolean; widths?: readonly number[] } = {},
): Promise<void> {
  const directory = resolve(cacheDir, "evidence", "desktop", state);
  if (evidenceRun) mkdirSync(directory, { recursive: true });
  const stamp = evidenceStamp();
  const failures: string[] = [];
  const requested = options.widths ?? widths;
  for (const width of evidenceRun ? requested : requested.slice(-1)) {
    await resize(app, page, width);
    for (const theme of ["light", "dark"] as const) {
      // The page's own media query, as the browser captures do; the window follows nativeTheme.
      await setTheme(app, theme);
      await page.emulateMedia({ colorScheme: theme });
      await page.waitForFunction(
        (dark) => window.matchMedia("(prefers-color-scheme: dark)").matches === dark,
        theme === "dark",
      );
      await page.waitForTimeout(300);
      const name = `${language}-${theme}-${width}`;
      const stamped = {
        spec: "desktop/shell",
        state,
        url: page.url(),
        width,
        height: HEIGHT,
        theme,
        language,
        head: stamp.head,
        dirtyPaths: stamp.dirtyPaths,
        at: new Date().toISOString(),
      };
      if (evidenceRun) {
        const png = await page.screenshot({ animations: "disabled" });
        writeFileSync(
          resolve(directory, `${name}.png`),
          stampPng(png, STAMP_KEYWORD, JSON.stringify(stamped)),
        );
      }
      const accessibility = options.scan === false ? [] : await scanInPage(page);
      if (evidenceRun)
        writeFileSync(
          resolve(directory, `${name}.json`),
          `${JSON.stringify({ ...stamped, image: `${name}.png`, accessibility }, null, 2)}\n`,
        );
      if (accessibility.length > 0) failures.push(`${name}:\n${describeViolations(accessibility)}`);
    }
  }
  await setTheme(app, "light");
  await page.emulateMedia({ colorScheme: null });
  await resize(app, page, 1280);
  await info.attach(`${state} evidence`, {
    body: JSON.stringify({
      evidence: evidenceRun,
      ...(evidenceRun ? { directory } : {}),
      ...stamp,
    }),
    contentType: "application/json",
  });
  expect
    .soft(failures.length, `WCAG 2.2 AA violations in ${state}\n${failures.join("\n")}`)
    .toBe(0);
}

/**
 * axe against WCAG 2.2 AA inside the page itself: its default run opens a second page to finish,
 * which an Electron window cannot.
 */
async function scanInPage(page: Page): Promise<AccessibilityViolation[]> {
  return scanAtRest(page, async () => {
    const result = await new AxeBuilder({ page })
      .setLegacyMode(true)
      .withTags([...wcagTags])
      .analyze();
    return violationsOf(result.violations);
  });
}

/**
 * Waits for the app's own page in place of a company that does not answer. Not `waitForURL`: it
 * fails on the company's load, which the app gives up on for this page.
 */
const notAnswering = (page: Page) =>
  expect(page).toHaveURL(/^novogent-shell:\/\/setup\//, { timeout: 30_000 });

async function closedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  await new Promise<void>((done) => server.close(() => done()));
  if (address === null || typeof address === "string") throw new Error("No port");
  return address.port;
}

/** The tray item the app registered, read over D-Bus the way a desktop's tray host reads it. */
function trayState(): { tooltip: string; labels: string[] } {
  const item = session.trayItems().at(-1);
  if (!item) throw new Error("The app registered no tray item.");
  const property = "org.freedesktop.DBus.Properties.Get";
  const tooltip = session.call(
    item.name,
    item.path,
    property,
    "org.kde.StatusNotifierItem",
    "ToolTip",
  );
  const menu = session
    .call(item.name, item.path, property, "org.kde.StatusNotifierItem", "Menu")
    .match(/objectpath '([^']+)'/)?.[1];
  if (!menu) throw new Error("The tray item names no menu.");
  const layout = session.call(
    item.name,
    menu,
    "com.canonical.dbusmenu.GetLayout",
    "0",
    "-1",
    "@as []",
  );
  // GVariant prints a string in double quotes when it holds a single quote.
  const labels = [
    ...layout.matchAll(/'label': <(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")>/g),
  ].map((match) => match[1] ?? match[2] ?? "");
  return { tooltip, labels };
}

/** The companies `desktop.json` keeps, in order, and the address of the one in front. */
function storedCompanies(directory: string): {
  companies: { id: string; server: string }[];
  front: string | null;
} {
  const saved: unknown = JSON.parse(readFileSync(join(directory, "desktop.json"), "utf8"));
  const list =
    typeof saved === "object" && saved !== null && "companies" in saved
      ? saved.companies
      : undefined;
  const companies = (Array.isArray(list) ? list : []).map((entry: unknown) => ({
    id: typeof entry === "object" && entry !== null && "id" in entry ? String(entry.id) : "",
    server:
      typeof entry === "object" && entry !== null && "server" in entry ? String(entry.server) : "",
  }));
  const front =
    typeof saved === "object" && saved !== null && "front" in saved ? String(saved.front) : null;
  return {
    companies,
    front: companies.find((company) => company.id === front)?.server ?? null,
  };
}

/** Clicks an application-menu item by id, or a company in the Window menu by its label. */
const clickMenu = (app: ElectronApplication, target: { id: string } | { company: string }) =>
  app.evaluate(({ Menu }, wanted) => {
    const items = (Menu.getApplicationMenu()?.items ?? []).flatMap((item) => [
      item,
      ...(item.submenu?.items ?? []),
    ]);
    const found = items.find((item) =>
      "id" in wanted
        ? item.id === wanted.id
        : typeof item.id === "string" &&
          item.id.startsWith("company:") &&
          item.label === wanted.company,
    );
    if (!found) throw new Error(`No menu item ${JSON.stringify(wanted)}`);
    found.click();
  }, target);

/** What a page asks that leaves its window: a new window, its own move, or a page in the browser. */
type Leaving = { open: string } | { go: string } | { browse: string };

/**
 * Has the page's own script ask for `what`, from a button the test presses, or with nobody
 * pressing anything. Answers whether a new window opened. It uses no locator: Playwright holds
 * those back after a move the shell refused, waiting for a page that never comes.
 */
async function leave(page: Page, what: Leaving, { press }: { press: boolean }): Promise<boolean> {
  const at = await page.evaluate((asked) => {
    const button = document.createElement("button");
    button.id = "e2e-leave";
    button.style.cssText =
      "position:fixed;inset-block-start:50%;inset-inline-start:50%;width:44px;height:44px;z-index:9999";
    button.addEventListener("click", () => {
      button.remove();
      document.body.dataset.left = "false";
      if ("open" in asked) document.body.dataset.left = String(window.open(asked.open) !== null);
      else if ("go" in asked) window.location.href = asked.go;
      else window.novogentDesktop?.openInBrowser(asked.browse);
    });
    delete document.body.dataset.left;
    document.body.append(button);
    const { x, y, width, height } = button.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  }, what);
  if (press) await page.mouse.click(at.x, at.y);
  // A click a script makes up runs the same handler, and is no press.
  else await page.evaluate(() => document.getElementById("e2e-leave")?.click());
  const left = () => page.evaluate(() => document.body.dataset.left);
  await expect.poll(left, { message: "the button was pressed" }).toBeDefined();
  return (await left()) === "true";
}

let shell: ElectronApplication | null = null;
let shellData = "";

test.afterEach(async () => {
  await shell?.close().catch(() => undefined);
  shell = null;
});

test("only the signed-in owner can pair a Hermes in the desktop window", async ({
  stack,
  owner,
}) => {
  const people = (await owner.session()).cookies;
  // They only see the Bot. A second person to work with it would turn its shared memory off, which
  // the group chat below reads.
  const rights = { message: false, share: false, assign: false, manage: true };
  const seen = [{ botId: fixtures.ada, rights }];
  const invitation = await createInvitationToken(stack, people, "Desktop member", seen);
  const member = await signUp(stack, newCredentials("Desktop member"), invitation);
  for (const [cookies, admin] of [
    [people, true],
    [member, false],
  ] as const) {
    const app = await launch(
      userDataDir({ companies: [{ id: randomUUID(), server: stack.web }], language: "en" }),
      "en",
    );
    try {
      const page = await app.firstWindow();
      await signInDesktop(app, page, stack, cookies);
      await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
        timeout: 60_000,
      });
      await page.goto(new URL("/settings/server", stack.web).href);
      await expect(page.locator("#novogent-plugin")).toBeVisible({ timeout: 60_000 });
      if (admin) {
        await page.locator("#pair-machine").click();
        await page.locator("#machine-label").fill("Studio");
        await page.locator("#issue-machine-code").click();
        await expect(page.locator("#machine-code")).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(page.locator("#machine-code")).toHaveCount(0);
      } else {
        await expect(page.locator("#hermes-machines")).toHaveCount(0);
      }
    } finally {
      await app.close();
    }
  }
});

test("the first run asks which Novogent, refuses what is not one, and opens it signed in", async ({
  stack,
  owner,
}, info) => {
  shellData = userDataDir();
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  const address = page.locator("#address");
  const connect = page.locator("#connect");
  const error = page.getByRole("alert");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which Novogent?");
  await expect(address, "the field takes the keyboard at once").toBeFocused();
  const startup = page.getByRole("checkbox", { name: "Open Novogent when this computer starts" });
  if (process.platform === "darwin") {
    await expect(startup, "a development run on a Mac cannot open itself at login").toBeHidden();
  } else {
    await expect(startup, "the first run opens Novogent at login unless unchecked").toBeChecked();
    if (!ownsAutostart) await startup.uncheck();
  }
  await expect(connect, "nothing to connect to yet").toBeDisabled();
  await expect(
    page.evaluate(() => ({
      setup: Object.isFrozen(window.novogentSetup),
      app: "novogentDesktop" in window,
    })),
    "the address page gets its own bridge and not the app's",
  ).resolves.toEqual({ setup: true, app: false });
  await expect(
    titleBar(page),
    "the address page draws the title bar under the window's own buttons",
  ).resolves.toMatchObject({ visible: true, height: 52, dragged: "drag" });
  await shoot(shell, page, info, "address-first", "en");
  await setTheme(shell, "dark");
  await page.waitForTimeout(500);
  await info.attach("native theme", {
    body: JSON.stringify({
      shouldUseDarkColors: await shell.evaluate(
        ({ nativeTheme }) => nativeTheme.shouldUseDarkColors,
      ),
      pageDark: await page.evaluate(
        () => window.matchMedia("(prefers-color-scheme: dark)").matches,
      ),
    }),
    contentType: "application/json",
  });
  await setTheme(shell, "light");

  const attempt = async (typed: string, expected: RegExp) => {
    await address.fill(typed);
    await expect(connect).toBeEnabled();
    await address.press("Enter");
    await expect(error).toHaveText(expected, { timeout: 30_000 });
    await expect(address).toHaveAttribute("aria-invalid", "true");
  };
  await attempt("not an address", /^Enter a web address such as novogent\.example\.com\.$/);
  await shoot(shell, page, info, "address-error", "en");
  await attempt("http://203.0.113.9", /Use the https address/);
  await attempt(`127.0.0.1:${await closedPort()}`, /Nothing answers at 127\.0\.0\.1/);
  await attempt(stack.server, /answers, but it is not Novogent/);

  await address.fill(stack.web);
  await address.press("Enter");
  await page.waitForURL(`${stack.web}/login`, { timeout: 60_000 });
  if (ownsAutostart) {
    const entry = readFileSync(autostartEntry, "utf8");
    expect(entry, "connected, the first run's answer opens this run at login").toContain(
      `" "${appDir}"`,
    );
    expect(entry).toContain("X-GNOME-Autostart-enabled=true");
  }
  // Signed out too, the window's ground is the frame's black under either theme the page shows.
  const app = shell;
  const ground = () =>
    app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.getBackgroundColor());
  for (const theme of ["light", "dark"]) {
    await page.evaluate((next) => localStorage.setItem("novogent-theme", next), theme);
    await page.reload();
    expect(await ground(), `the frame's black under the ${theme} page`).toBe(FRAME);
  }
  await page.evaluate(() => localStorage.removeItem("novogent-theme"));
  await page.reload();
  expect(
    await page.evaluate(() => getComputedStyle(document.body).backgroundSize),
    "the page's top row is the title bar's colour from its first paint, under the buttons",
  ).toBe("100% 52px");

  // Signed out, the window signs in through the person's browser, where passkeys work: the
  // bridge opens the approval page there, and the window signs in once it is approved.
  await expect(page.locator('button[name="passkey"]')).toHaveCount(0);
  await page.locator('button[name="browser"]').click();
  await expect(page.locator("#desktop-code")).toBeVisible({ timeout: 30_000 });
  await shoot(shell, page, info, "sign-in-waiting", "en");
  const launched = shell;
  await expect.poll(async () => (await opened(launched)).length).toBe(1);
  const [approval = ""] = await opened(launched);
  const approvalUrl = new URL(approval);
  expect(approvalUrl.origin, "the company's Novogent, in the browser").toBe(
    new URL(stack.web).origin,
  );
  expect(approvalUrl.pathname).toBe("/device");
  const userCode = approvalUrl.searchParams.get("user_code") ?? "";
  expect(userCode).toMatch(/^[A-Z0-9]{8}$/);
  await answerDesktopCode(stack, (await owner.session()).cookies, userCode, true);
  await expect(
    page.locator(`a[href="/bots/${fixtures.ada}"]`).first(),
    "signed in, the roster",
  ).toBeVisible({
    timeout: 60_000,
  });

  const bridge = await page.evaluate(() => {
    const desktop = window.novogentDesktop;
    return {
      frozen: Boolean(desktop && Object.isFrozen(desktop)),
      platform: desktop?.platform,
      setup: "novogentSetup" in window,
      functions: desktop
        ? [
            "setAttention",
            "notify",
            "setLanguage",
            "setTheme",
            "openInBrowser",
            "showMenu",
            "onOpen",
          ].every((name) => typeof desktop[name as keyof typeof desktop] === "function")
        : false,
    };
  });
  expect(bridge).toEqual({
    frozen: true,
    platform:
      process.platform === "darwin" ? "mac" : process.platform === "win32" ? "windows" : "linux",
    setup: false,
    functions: true,
  });
  expect(storedCompanies(shellData), "the company is remembered, in front").toEqual({
    companies: [{ id: expect.any(String), server: new URL(stack.web).origin }],
    front: new URL(stack.web).origin,
  });

  // The window draws no system title bar: the wide frame's top row is the title bar, a narrow
  // window gets a strip, and Windows and Linux open the application menu from its button.
  await expect
    .poll(() => titleBar(page), { message: "the wide frame's top row is the title bar" })
    .toMatchObject({
      visible: true,
      height: 52,
      mode: "frame",
      dragged: "drag",
      rowsReach: true,
      controlsKeepClear: true,
      controlsClick: true,
    });
  // With the buttons at the start, the frame over the island, the list's head and the home's
  // blank top are the title bar too; with them at the end the row over the island is.
  const { leading } = await islandTop(page);
  await expect
    .poll(() => islandTop(page), { message: "the island's top rows follow the window's buttons" })
    .toMatchObject(
      leading ? { frame: true, rows: 3, dragged: true, controlsClick: true } : { frame: false },
    );
  // Small text shrinks the page's rem but not the window's buttons: the row keeps their height.
  await page.evaluate(() => localStorage.setItem("novogent-text-size", "small"));
  await page.reload();
  const company = page.locator('[data-menu="company-switcher"]');
  await expect(company).toBeVisible({ timeout: 60_000 });
  await expect
    .poll(() => titleBar(page), { message: "small text keeps the title bar's height" })
    .toMatchObject({ height: 52, rowsReach: true });
  expect(
    (await company.boundingBox())?.y,
    "the company starts under the window's buttons",
  ).toBeGreaterThanOrEqual(52);
  await page.evaluate(() => localStorage.removeItem("novogent-text-size"));
  await page.reload();
  await expect(company).toBeVisible({ timeout: 60_000 });
  if (process.platform !== "darwin") {
    await app.evaluate(({ Menu }) => {
      const menu = Menu.getApplicationMenu();
      if (!menu) throw new Error("The app has no application menu.");
      menu.popup = (options) => {
        Object.assign(globalThis, { novogentMenuAt: { x: options?.x, y: options?.y } });
      };
    });
    const button = page.locator("[data-window-menu]");
    await button.click();
    const box = await button.boundingBox();
    if (!box) throw new Error("The menu button has no box.");
    await expect
      .poll(() => app.evaluate(() => (globalThis as { novogentMenuAt?: unknown }).novogentMenuAt), {
        message: "the menu button opens the application menu under it",
      })
      .toEqual({ x: Math.round(box.x), y: Math.round(box.y + box.height) });
  }
  await resize(app, page, 390);
  await expect
    .poll(() => titleBar(page), { message: "a narrow window gets the strip" })
    .toMatchObject({ mode: "strip", height: 52, dragged: "drag", controlsKeepClear: true });
  await resize(app, page, 1280);

  const labels = await menuLabels(shell);
  expect(labels).toEqual(
    process.platform === "darwin"
      ? ["Novogent Dev", "File", "Edit", "View", "Go", "Window"]
      : ["File", "Edit", "View", "Go", "Window", "Help"],
  );
  await shoot(shell, page, info, "app-roster", "en", { scan: false, widths: [1280] });

  // The desktop window uses the same personal menu as the browser.
  await company.click();
  const account = page.locator("[data-account-card]");
  // The menu's module comes with its first press, over the same six connections that the page's
  // first reads hold while the development Hermes still loads its profiles.
  await expect(account.locator('[data-action="add-company"]')).toBeVisible({ timeout: 60_000 });
  await expect(account.locator("[data-company]")).toHaveCount(0);
  await account.locator('[data-account="profile"]').click();
  const editMenu = page.locator("#edit-menu");
  const waitingLink = page.locator('[data-rail-link="/waiting"]');
  await expect(waitingLink).toBeVisible();
  await editMenu.click();
  await page.locator('[data-menu-item="waiting"] [data-action="menu-hide"]').click();
  await page.locator('[data-action="menu-save"]').click();
  await expect(waitingLink).toHaveCount(0);
  await editMenu.click();
  await page.locator('[data-action="menu-reset"]').click();
  await expect(waitingLink).toBeVisible();
  await openWorkspace(page);
  await expect(page.locator("main a#company-policy")).toBeVisible();

  // The Server settings page in the desktop window reads Novogent's Hermes plugin through the server.
  await page.goto(new URL("/settings/server", stack.web).href);
  await expect(page.locator("#novogent-plugin [data-plugin-version]")).toHaveText(
    /^\d+\.\d+\.\d+$/,
    {
      timeout: 60_000,
    },
  );

  // Settings turn opening at login off and on again, on this computer only.
  if (ownsAutostart) {
    await page.goto(new URL("/settings/about", stack.web).href);
    const openAtLogin = page.getByRole("switch", { name: "Open when this computer starts" });
    await expect(openAtLogin).toHaveAttribute("aria-checked", "true", { timeout: 60_000 });
    await openAtLogin.click();
    await expect(openAtLogin).toHaveAttribute("aria-checked", "false");
    expect(existsSync(autostartEntry), "off takes the entry away").toBe(false);
    await openAtLogin.click();
    await expect(openAtLogin).toHaveAttribute("aria-checked", "true");
    expect(existsSync(autostartEntry), "on writes it again").toBe(true);
  }
});

test("the window keeps to the company's Novogent and sends other links to the browser", async ({
  stack,
}) => {
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
  await expect(
    page.locator(`a[href="/bots/${fixtures.ada}"]`).first(),
    "opened without asking again",
  ).toBeVisible({
    timeout: 60_000,
  });

  // A script alone opens nothing outside the window: each needs a press of the person's.
  for (const what of [
    { open: "https://example.com/unpressed" },
    { go: "https://example.com/unpressed" },
    { browse: "/device" },
    { open: "" },
  ])
    expect(await leave(page, what, { press: false }), "no window opens").toBe(false);
  await page.waitForTimeout(500);
  expect(await opened(shell), "nothing reaches the browser unpressed").toEqual([]);

  const link = { open: "https://example.com/novogent-e2e" };
  expect(await leave(page, link, { press: true })).toBe(false);
  expect(await leave(page, { open: "file:///etc/hostname" }, { press: true })).toBe(false);
  await leave(page, { go: "https://example.com/elsewhere" }, { press: true });
  await page.waitForTimeout(500);
  expect(new URL(page.url()).origin, "the window stays on the company's Novogent").toBe(
    new URL(stack.web).origin,
  );
  // The bridge opens only pages of the company's Novogent in the browser.
  for (const path of ["//example.com/evil", "https://example.com/evil", "/device"])
    await leave(page, { browse: path }, { press: true });
  await page.waitForTimeout(500);
  expect(await opened(shell)).toEqual([
    "https://example.com/novogent-e2e",
    "https://example.com/elsewhere",
    `${new URL(stack.web).origin}/device`,
  ]);

  // A connection's sign-in tab: an empty window the page moves to the sign-in, without the bridge.
  const signIn = shell.waitForEvent("window");
  expect(await leave(page, { open: "" }, { press: true })).toBe(true);
  const child = await signIn;
  const titles = () =>
    shell?.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((window) => window.getTitle()),
    );
  await expect
    .poll(titles, { message: "until it has an address, it says whose window it is" })
    .toContain(new URL(stack.web).host);
  expect(await child.evaluate(() => "novogentDesktop" in window || "novogentSetup" in window)).toBe(
    false,
  );
  await child.close();

  expect(
    await page.evaluate(async () => ({
      notifications: Notification.permission,
      geolocation: (await navigator.permissions.query({ name: "geolocation" })).state,
    })),
    "the company's Novogent may notify; nothing else is granted",
  ).toEqual({ notifications: "granted", geolocation: expect.not.stringMatching(/^granted$/) });

  await shell.evaluate(
    ({ app }, link) => app.emit("second-instance", {}, ["novogent", link], "/"),
    `novogent://bots/${fixtures.ada}`,
  );
  await page.waitForURL(`${stack.web}/bots/${fixtures.ada}`, { timeout: 30_000 });

  // A connect link adds a company: the address page in a window of its own, the field filled.
  const adding = shell.waitForEvent("window");
  await shell.evaluate(
    ({ app }, link) => app.emit("second-instance", {}, ["novogent", link], "/"),
    "novogent://connect?server=novogent.example.com",
  );
  const add = await adding;
  await add.waitForURL("novogent-shell://setup/**");
  await expect(add.getByRole("heading", { level: 1 })).toHaveText("Add a workspace");
  await expect(add.locator("#address"), "the link fills the field").toHaveValue(
    "novogent.example.com",
  );
  // The window closes on the key's press, before a key-up could reach it.
  await add.keyboard.down("Escape");
  await expect.poll(() => add.isClosed(), { message: "Back closes the page" }).toBe(true);
  expect(new URL(page.url()).origin, "the company's window stays where it was").toBe(
    new URL(stack.web).origin,
  );
});

test("an app beside the chat that keeps asking for windows gets none, and a link pressed in the chat opens alone", async ({
  stack,
  owner,
}) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const name = `desktop-windows-${tag}`;
  const file = `apps/${name}.html`;
  const link = `https://example.com/pressed-${tag}`;
  const about = { name, title: "Asks for windows" };
  mkdirSync(join(workingFolder(), "apps"), { recursive: true });
  writeFileSync(
    join(workingFolder(), file),
    `<!doctype html><html><head><meta charset="utf-8"><title>Asks for windows</title>
<script type="application/json" id="novogent-app">${JSON.stringify(about)}</script></head>
<body><p id="tries">0</p><script>
let tries = 0;
setInterval(() => {
  window.open("https://example.com/from-the-app");
  document.getElementById("tries").textContent = String((tries += 1));
}, 50);
</script></body></html>`,
  );
  try {
    await rpc(stack, "apps/publish", { page: file }, cookies);
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await resize(shell, page, 1280);
    await page.goto(new URL(`/bots/${fixtures.ada}`, stack.web).href);
    const composer = page.locator("#composer");
    await expect(composer).toBeVisible({ timeout: 60_000 });
    const log = page.getByRole("log");
    await composer.fill(`Read [the guide](${link})`);
    await composer.press("Enter");
    const guide = log
      .locator("article")
      .filter({ hasText: "Fake reply: Read" })
      .locator(`a[href="${link}"]`);
    await expect(guide).toBeVisible({ timeout: 90_000 });
    await composer.fill(`Show it [[scenario: page /apps/${name}]]`);
    await composer.press("Enter");
    await log.locator(`a[data-page-card][href="/apps/${name}"]`).last().click({ timeout: 60_000 });
    const tries = page
      .locator(`[data-panel-app="${name}"] [data-app-frame="${name}"] iframe`)
      .contentFrame()
      .locator("#tries");
    await expect(tries).not.toHaveText("0", { timeout: 60_000 });
    const at = page.url();

    // Every key is a press in the page, and the frame asks between them; none is the frame's.
    const before = Number(await tries.textContent());
    await composer.pressSequentially("Typed while the app asks", { delay: 40 });
    await guide.click();
    await expect.poll(() => opened(shell as ElectronApplication)).toContain(link);
    await page.waitForTimeout(1_000);
    expect(Number(await tries.textContent()), "the app went on asking").toBeGreaterThan(before);
    expect(await opened(shell), "only the link the person pressed opens").toEqual([link]);
    expect(page.url(), "the window stays on the chat").toBe(at);
    await expectWritten(composer, "Typed while the app asks");
    await composer.fill("");
  } finally {
    await rpc(stack, "apps/remove", { name }, cookies).catch(() => undefined);
    rmSync(join(workingFolder(), file), { force: true });
  }
});

test("what waits for the person reaches the tray, the badge, a native note and quick chat", async ({
  stack,
  owner,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const { nameOf: named, main: mainId } = fixtures;

  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
    timeout: 60_000,
  });

  // A question from bora: its face in the window within 2 s, what its face's panel says, then the
  // count, the tray and the badge.
  const face = page.locator(`[data-face-peek="${fixtures.bora}"]`).filter({ visible: true });
  const faceState = face.locator(".ng-face");
  await expect(faceState).not.toHaveAttribute("data-state", /thinking|working|waiting/, {
    timeout: 90_000,
  });
  const sent = Date.now();
  await rpc(stack, "bots/send", { botId: fixtures.bora, text: "[[scenario: question]]" }, cookies);
  try {
    await expect(faceState).toHaveAttribute("data-state", /thinking|working|waiting/, {
      timeout: 2_000,
    });
    info.annotations.push({
      type: "face",
      description: `bora's face in the desktop window changed ${Date.now() - sent} ms after the send`,
    });
    await expect(faceState).toHaveAttribute("data-state", "waiting", { timeout: 60_000 });
    await face.click();
    await expect(
      page.locator(`[data-now="${fixtures.bora}"] a[href="/bots/${fixtures.bora}"]`),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(`[data-now="${fixtures.bora}"]`)).toHaveCount(0);
    await expect
      .poll(() => shell?.evaluate(({ app }) => app.getBadgeCount()), { timeout: 60_000 })
      .toBeGreaterThanOrEqual(1);
    if (session.recording) {
      await expect
        .poll(
          () => trayState().labels.some((label) => label.startsWith(`${named(fixtures.bora)}: `)),
          {
            timeout: 30_000,
          },
        )
        .toBe(true);
      const tray = trayState();
      expect(tray.tooltip).toMatch(/Bots? needs? you/);
      expect(tray.labels).toEqual(
        expect.arrayContaining(["Open Novogent", `Chat with ${named(mainId)}`, "Quit Novogent"]),
      );
      await info.attach("tray", {
        body: JSON.stringify(tray, null, 2),
        contentType: "application/json",
      });
    } else {
      unreached(
        info,
        "tray-contents",
        "the tray is read over D-Bus on a Linux recording session only",
      );
    }
  } finally {
    await rpc(stack, "bots/stop", { botId: fixtures.bora }, cookies).catch(() => undefined);
  }

  // Quick chat, through its menu item (the global shortcut's own key press needs a real desktop).
  const pressQuickChat = () =>
    shell!.evaluate(({ Menu }) =>
      Menu.getApplicationMenu()?.getMenuItemById("quick-chat")?.click(),
    );
  const before = page.url();
  const [quick] = await Promise.all([shell.waitForEvent("window"), pressQuickChat()]);
  await quick.waitForURL(`${stack.web}/bots/${mainId}`, { timeout: 30_000 });
  await expect(
    quick.locator("#composer"),
    "the cursor waits in the main Bot's composer",
  ).toBeFocused({
    timeout: 30_000,
  });
  expect(page.url(), "the company's window stays where it was").toBe(before);
  const quickWindow = await shell.browserWindow(quick);
  const quickState = () =>
    quickWindow.evaluate((window) => ({ on: window.isVisible(), top: window.isAlwaysOnTop() }));
  expect(await quickState()).toEqual({ on: true, top: true });
  await quick.locator("[data-aside-on-top]").click();
  await expect.poll(quickState).toEqual({ on: true, top: false });
  await quick.locator("#composer").press("Escape");
  await expect.poll(async () => (await quickState()).on, "Escape puts it away").toBe(false);
  await pressQuickChat();
  await expect.poll(async () => (await quickState()).on).toBe(true);

  // One chat turn typed there: the fake model's reply streams into its log.
  const typed = `Desktop turn ${Date.now().toString(36)}`;
  await quick.locator("#composer").fill(typed);
  await quick.locator("#composer").press("Enter");
  await expect(
    quick
      .getByRole("log")
      .locator("article")
      .filter({ hasText: `Fake reply: ${typed}` }),
  ).toBeVisible({ timeout: 90_000 });

  // Its title bar takes the chat to the company's window.
  await quick.locator("[data-aside-to-main]").click();
  await page.waitForURL(`${stack.web}/bots/${mainId}`, { timeout: 30_000 });
  await expect.poll(async () => (await quickState()).on).toBe(false);
  const chatLog = page.getByRole("log");
  await expect(chatLog.locator("article").filter({ hasText: `Fake reply: ${typed}` })).toBeVisible({
    timeout: 90_000,
  });
  await expect(chatLog.locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });

  // The chat's menu opens it once in a window of its own, beside the company's.
  const ownWindow = async () => {
    await page.locator("#chat-menu").click();
    await page.locator('[data-item="own-window"]').click();
  };
  const [own] = await Promise.all([shell.waitForEvent("window"), ownWindow()]);
  await expect(own.locator("#composer")).toBeVisible({ timeout: 30_000 });
  expect(new URL(own.url()).pathname).toBe(`/bots/${mainId}`);
  const count = shell.windows().length;
  await ownWindow();
  await expect(page.locator('[data-item="own-window"]')).toHaveCount(0);
  expect(shell.windows(), "a chat that has its window comes forward").toHaveLength(count);
  await (await shell.browserWindow(own)).evaluate((window) => window.close());
  await expect.poll(() => shell!.windows().length).toBe(count - 1);
  const mainWindow = await shell.browserWindow(page);
  await mainWindow.evaluate((window) => window.focus());

  // A reply while the window is away: a native note with the Bot's name and its reply.
  if (session.recording)
    expect(session.notes(), "no note while the window is in front, nor for what was there").toEqual(
      [],
    );
  await mainWindow.evaluate((window) => window.hide());
  const tag = `Desktop note ${Date.now().toString(36)}`;
  await rpc(stack, "bots/send", { botId: fixtures.ada, text: tag }, cookies);
  if (session.recording) {
    await expect
      .poll(() => session.notes().find((note) => note.body.includes(tag)), { timeout: 90_000 })
      .toMatchObject({ summary: named(fixtures.ada) });
    expect(
      session.notes(),
      "one note, for the new reply only: none for the reply the window showed",
    ).toEqual([{ summary: named(fixtures.ada), body: expect.stringContaining(tag) }]);
    await info.attach("notes", {
      body: JSON.stringify(session.notes(), null, 2),
      contentType: "application/json",
    });
  } else {
    unreached(
      info,
      "native-note",
      "notes are read from the notification service on a Linux recording session only",
    );
  }
  await mainWindow.evaluate((window) => window.show());

  // The page's language reaches the menus.
  await page.evaluate(() => window.novogentDesktop?.setLanguage("tr"));
  await expect.poll(() => menuLabels(shell as ElectronApplication)).toContain("Düzen");
  await page.evaluate(() => window.novogentDesktop?.setLanguage("en"));
  await expect.poll(() => menuLabels(shell as ElectronApplication)).toContain("Edit");

  unreached(info, "note-click", "the stand-in notification service does not send a click back");
  unreached(info, "global-shortcut-key", "a global key press needs the desktop's shortcut portal");
});

test("the person's notification choices shape the desktop notes: hidden text, a Bot turned off, quiet hours", async ({
  stack,
  owner,
}, info) => {
  const cookies = (await owner.session()).cookies;
  await rpc(stack, "bots/stop", { botId: fixtures.ada }, cookies);
  await rpc(stack, "bots/stop", { botId: fixtures.bora }, cookies);
  const adaName = fixtures.nameOf(fixtures.ada);
  shell = await launch(shellData, "en");
  const app = shell;
  const page = await app.firstWindow();
  const hide = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.hide());
  const show = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
  const settled = async (botId: string) => {
    const face = page.locator(`[data-face-peek="${botId}"]`).filter({ visible: true });
    await expect(face.locator(".ng-face")).not.toHaveAttribute(
      "data-state",
      /thinking|working|waiting/,
      { timeout: 90_000 },
    );
  };
  try {
    // The desktop app never signs up for Web Push, yet its settings offer the choices, which its
    // own notes follow.
    await page.goto(new URL("/settings/notifications", page.url()).href);
    await expect(page.locator("#notifications-unavailable")).toHaveAttribute(
      "data-reason",
      "desktop",
      { timeout: 60_000 },
    );
    const hideSwitch = page.locator("#notifications-hide").getByRole("switch");
    await expect(hideSwitch).toHaveAttribute("aria-checked", "false");
    await hideSwitch.click();
    await expect(hideSwitch).toHaveAttribute("aria-checked", "true");
    // Which Bots notify the person is a page of its own under Settings.
    await page.locator("#notifications-bots").click();
    const boraLevel = page.locator(`[id="notifications-level-${fixtures.bora}"]`);
    await choose(page, boraLevel, "off");
    await expect(boraLevel).toHaveAttribute("data-value", "off");
    await shoot(app, page, info, "notification-choices", "en", { widths: [1280] });

    // What the page asks the shell to show, read beside the shell's own listener on that channel.
    await app.evaluate(({ ipcMain }) => {
      const sent: unknown[] = [];
      Object.assign(globalThis, { novogentSent: sent });
      ipcMain.on("novogent:notify", (_event, note: unknown) => sent.push(note));
    });
    const sentNotes = async () => {
      const sent = await app.evaluate(
        () => (globalThis as { novogentSent?: unknown[] }).novogentSent ?? [],
      );
      return sent.flatMap((note) =>
        typeof note === "object" && note !== null && "botId" in note && "body" in note
          ? [
              {
                botId: String(note.botId),
                body: String(note.body),
                silent: "silent" in note && note.silent === true,
              },
            ]
          : [],
      );
    };

    // Hidden text: the note names the Bot and says it replied, without the reply; bora, turned
    // off, sends none.
    await page.goto(new URL("/", page.url()).href);
    await settled(fixtures.ada);
    await settled(fixtures.bora);
    const seen = session.notes().length;
    await hide();
    // A reply the person stopped, here from another device, is no news and repeats no older one.
    const adaFace = page.locator(`[data-face-peek="${fixtures.ada}"]`).filter({ visible: true });
    const stopped = "Tell me everything [[scenario: long]]";
    await rpc(stack, "bots/send", { botId: fixtures.ada, text: stopped }, cookies);
    await expect(adaFace.locator(".ng-face")).toHaveAttribute("data-state", /thinking|working/, {
      timeout: 60_000,
    });
    await rpc(stack, "bots/stop", { botId: fixtures.ada }, cookies);
    await settled(fixtures.ada);
    await page.waitForTimeout(5_000);
    expect(await sentNotes(), "a stopped reply sends no note").toEqual([]);
    const hidden = `Hidden note ${Date.now().toString(36)}`;
    await rpc(stack, "bots/send", { botId: fixtures.ada, text: hidden }, cookies);
    const boraTag = `Muted note ${Date.now().toString(36)}`;
    await rpc(stack, "bots/send", { botId: fixtures.bora, text: boraTag }, cookies);
    await expect
      .poll(async () => (await sentNotes()).map((note) => note.botId), { timeout: 90_000 })
      .toContain(fixtures.ada);
    // A note that never comes is shown by bora's reply being stored, then a moment for the page.
    await expect
      .poll(
        async () => {
          const chat = await rpc(
            stack,
            "bots/history",
            { botId: fixtures.bora, limit: 20 },
            cookies,
          ).catch(() => null);
          return JSON.stringify(chat ?? "").includes(`Fake reply: ${boraTag}`);
        },
        { timeout: 90_000 },
      )
      .toBe(true);
    await page.waitForTimeout(3_000);
    expect(await sentNotes(), "ada's note says it replied, and bora sends none").toEqual([
      { botId: fixtures.ada, body: "Sent a reply", silent: false },
    ]);
    if (session.recording) {
      expect(session.notes().slice(seen), "the desktop shows the note without the reply").toEqual([
        { summary: adaName, body: "Sent a reply" },
      ]);
    } else {
      unreached(
        info,
        "note-choices-shown",
        "notes are read from the notification service on a Linux recording session only",
      );
    }
    await show();

    // Quiet hours around now: the note still comes, asked to be silent. Electron passes `silent`
    // to macOS and Windows; its Linux notes never ask for a sound, so the stand-in cannot tell.
    const clock = new Date();
    const minute = clock.getHours() * 60 + clock.getMinutes();
    await rpc(
      stack,
      "notifications/update",
      {
        hideContent: false,
        quietHours: { start: (minute + 1380) % 1440, end: (minute + 60) % 1440 },
      },
      cookies,
    );
    await page.reload();
    await settled(fixtures.ada);
    const before = session.notes().length;
    await hide();
    const quiet = `Quiet note ${Date.now().toString(36)}`;
    await rpc(stack, "bots/send", { botId: fixtures.ada, text: quiet }, cookies);
    await expect
      .poll(async () => (await sentNotes()).find((note) => note.body.includes(quiet)), {
        timeout: 90_000,
      })
      .toMatchObject({ botId: fixtures.ada, silent: true });
    if (session.recording) {
      await expect
        .poll(
          () =>
            session
              .notes()
              .slice(before)
              .map((note) => note.body),
          { timeout: 30_000 },
        )
        .toEqual([expect.stringContaining(quiet)]);
    }
    unreached(
      info,
      "quiet-hours-sound",
      "only macOS and Windows show that a silent note makes no sound",
    );
    await info.attach("notes", {
      body: JSON.stringify(
        { sent: await sentNotes(), shown: session.notes().slice(seen) },
        null,
        2,
      ),
      contentType: "application/json",
    });
    await show();
  } finally {
    await rpc(
      stack,
      "notifications/update",
      { hideContent: false, quietHours: null },
      cookies,
    ).catch(() => undefined);
    await rpc(stack, "notifications/setBot", { botId: fixtures.bora, level: "all" }, cookies).catch(
      () => undefined,
    );
  }
});

test("a reply goes on while the window is offline or hidden, and shows once when it is back", async ({
  stack,
  owner,
}) => {
  const cookies = (await owner.session()).cookies;
  // A turn left running by an earlier spec would answer for this message.
  await rpc(stack, "bots/stop", { botId: fixtures.ada }, cookies);
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  const subscriptions = countLiveCalls(page, "bots.events");
  await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
    timeout: 60_000,
  });
  await page.goto(new URL(`/bots/${fixtures.ada}`, page.url()).href);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  const message = `Desktop reconnect ${Math.random().toString(36).slice(2, 10)} [[scenario: long]]`;
  await composer.fill(message);
  await composer.press("Enter");
  const log = page.getByRole("log");
  const live = log.locator('article[aria-busy="true"]');
  await expect(live).toContainText("A long reply", { timeout: 60_000 });

  // The connection drops and comes back while the reply is written.
  const offline = page.locator("#chat-dock > [role=status]");
  await page.context().setOffline(true);
  await expect(offline).toBeVisible({ timeout: 30_000 });
  await page.context().setOffline(false);
  await expect(offline).toBeHidden({ timeout: 10_000 });
  await expect(live, "the reply still being written comes back live").toHaveCount(1);

  await page.evaluate(() => {
    if (!window.novogentDesktop) throw new Error("Missing desktop bridge");
    window.novogentDesktop.onWake((event) => {
      if (event.reason === "shown") document.body.dataset.wakeAfter = String(event.awayMs);
    });
  });
  const reopen = await hideCompany(shell, page);
  await page.waitForTimeout(16_000);
  const beforeShow = subscriptions();
  expect(beforeShow).toBeGreaterThan(0);
  await reopen();
  await expect
    .poll(() => page.evaluate(() => Number(document.body.dataset.wakeAfter ?? 0)))
    .toBeGreaterThanOrEqual(15000);
  await expect.poll(subscriptions, { timeout: 10_000 }).toBeGreaterThan(beforeShow);
  await expect(live).toHaveCount(0, { timeout: 120_000 });
  await expect(log.getByText(message, { exact: true })).toHaveCount(1);
  const after = (needle: string) =>
    log.evaluate(
      (element, [mark, text]) => {
        const all = element.textContent ?? "";
        const from = all.indexOf(mark);
        return from < 0 ? -1 : all.slice(from).split(text).length - 1;
      },
      [message, needle] as const,
    );
  await expect.poll(() => after("That is the end of the long reply."), { timeout: 30_000 }).toBe(1);
  await expect.poll(() => after("A long reply")).toBe(1);
});

test("a group chat in the window: naming nobody asks both Bots, each answering from its own memory", async ({
  stack,
  owner,
}) => {
  const cookies = (await owner.session()).cookies;
  // One memory entry each, written before the group's first turn (Hermes reads memory as a member's
  // session starts) and taken away after.
  const tag = Date.now().toString(36);
  const facts = { ada: `Codeword: amber-${tag}`, bora: `Codeword: cobalt-${tag}` };
  const written: string[] = [];
  for (const [bot, fact] of Object.entries(facts)) {
    const memories = join(devHermesHome, "profiles", bot, "memories");
    // Hermes keeps a `.lock` beside a memory file once it has locked it; the lock holds no memory.
    const files = existsSync(memories)
      ? readdirSync(memories).filter((name) => !name.endsWith(".lock"))
      : [];
    if (files.length > 0)
      throw new Error(`${bot} already remembers something: ${files.join(", ")}`);
    mkdirSync(memories, { recursive: true });
    writeFileSync(join(memories, "MEMORY.md"), fact);
    written.push(memories);
  }
  let groupId = "";
  try {
    const made: unknown = await rpc(
      stack,
      "groups/create",
      { name: `Desktop group ${tag}`, botIds: [fixtures.ada, fixtures.bora] },
      cookies,
      120_000,
    );
    groupId = typeof made === "object" && made !== null && "id" in made ? String(made.id) : "";
    expect(groupId).toMatch(/^g-/);
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    const row = page.locator(`a[href="/groups/${groupId}"]`).first();
    await expect(row).toBeVisible({ timeout: 60_000 });
    await row.click();
    const composer = page.locator("#group-composer");
    await expect(composer).toBeVisible({ timeout: 60_000 });
    await composer.fill("What is your codeword? [[scenario: recall codeword]]");
    await composer.press("Enter");
    const said = (bot: string, text: string) =>
      page.getByRole("log").locator(`section[data-speaker="${bot}"]`).filter({ hasText: text });
    await expect(said(fixtures.ada, facts.ada)).toHaveCount(1, { timeout: 120_000 });
    await expect(said(fixtures.bora, facts.bora)).toHaveCount(1, { timeout: 120_000 });
    await expect(page.locator("#group-send")).toBeVisible({ timeout: 120_000 });
    await expect(said(fixtures.ada, facts.bora)).toHaveCount(0);
    await expect(said(fixtures.bora, facts.ada)).toHaveCount(0);
  } finally {
    if (groupId) await rpc(stack, "groups/remove", { groupId }, cookies).catch(() => undefined);
    for (const memories of written)
      for (const name of readdirSync(memories)) rmSync(join(memories, name), { force: true });
  }
});

test("a routine set up in the window's chat runs on time, and its result arrives in that chat", async ({
  stack,
  owner,
}) => {
  test.setTimeout(360_000);
  const cookies = (await owner.session()).cookies;
  const name = `Desktop routine ${Date.now().toString(36)}`;
  const removeMine = async () => {
    const list = (await rpc(stack, "routines/all", undefined, cookies, 60_000)) as {
      routines: { id: string; name: string; botId: string }[];
    };
    for (const { botId, id } of list.routines.filter((each) => each.name === name))
      await rpc(stack, "routines/remove", { botId, routineId: id }, cookies);
  };
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    const row = page.locator(`a[href="/bots/${fixtures.bora}"]`).first();
    await expect(row).toBeVisible({ timeout: 60_000 });
    await row.click();
    // The chat open before it has the same composer for a moment after the address changed, and
    // would set the routine up on its own Bot.
    await expect(page).toHaveURL(`${stack.web}/bots/${fixtures.bora}`);
    const composer = page.locator("#composer");
    await expect(composer).toHaveAccessibleName(/bora/i, { timeout: 60_000 });
    await composer.fill(`Every minute, please [[scenario: routine-soon ${name}]]`);
    await composer.press("Enter");
    const log = page.getByRole("log");
    await expect(
      log.locator("article").filter({ hasText: `I set up the routine ${name}` }),
    ).toBeVisible({ timeout: 90_000 });
    // Hermes's scheduler checks every minute; the result is written into the chat with no turn.
    await expect(
      log
        .locator(`article[data-routine-result="${name}"] [data-result-peek]`)
        .filter({ hasText: "Fake reply" }),
      "the routine's result arrives in the open chat",
    ).toBeVisible({ timeout: 200_000 });
  } finally {
    // Left behind, it would run every minute in the development Hermes.
    await removeMine();
  }
});

test("namesakes in the window keep their faces, activity and chat links", async ({
  stack,
  owner,
}) => {
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await expect(page.locator("a[data-roster-link]").first()).toBeVisible({ timeout: 60_000 });
  await openNamesakes(page, stack, owner, fixtures);
});

test("a new Bot in the window and its retry stay on the chosen computer", async ({ stack }) => {
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await expect(page.locator("a[data-roster-link]").first()).toBeVisible({ timeout: 60_000 });
  await checkBotPlacement(page, stack, fixtures);
});

test("Models in the window keeps the selected computer when its local engine is unavailable", async ({
  stack,
}) => {
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await expect(page.locator("a[data-roster-link]").first()).toBeVisible({ timeout: 60_000 });
  await checkModelHomes(page, stack, fixtures);
});

test("a Bot's page in the window changes its name, title, look, model, abilities and connections, and the Bot list shows them", async ({
  stack,
  owner,
}) => {
  test.setTimeout(360_000);
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `desk-${tag}`;
  const id = await createBot(
    stack,
    { profileName, name: `Desk ${tag}`, hue: 120, role: "", soul: "" },
    cookies,
  );
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    const row = page.locator(`a[data-roster-link="${id}"]`).filter({ visible: true }).first();
    await expect(row).toBeVisible({ timeout: 60_000 });
    await page.goto(new URL(`/bots/${id}/about`, stack.web).href);
    const editor = page.locator("main #look");
    await expect(editor.locator("input").first()).toBeVisible({ timeout: 60_000 });
    // A new Bot's shape comes from its id, and the drawer saves only a look that differs from it.
    const worn = await page
      .locator('main [role="img"][data-shape]')
      .first()
      .getAttribute("data-shape");
    const shape = worn === "retro-bot" ? "ghost" : "retro-bot";
    await editor.locator("input").first().fill(`Desk renamed ${tag}`);
    await editor.locator('input[name="role"]').fill(`Works at the desk ${tag}`);
    await editor.locator('button[name="edit-look"]').click();
    const drawer = page.locator("dialog[data-avatar-drawer]");
    await drawer.locator(`[role="radio"]:has([data-shape-option="${shape}"])`).click();
    await drawer.locator('button[name="look-done"]').click();
    await expect(drawer).toHaveCount(0, { timeout: 60_000 });

    await expect(page.locator("main h1")).toHaveText(`Desk renamed ${tag}`, { timeout: 60_000 });
    await expect(page.locator('main [role="img"]').first()).toHaveAttribute("data-shape", shape);
    await expect(row, "the Bot list in the window shows the new name").toContainText(
      `Desk renamed ${tag}`,
      { timeout: 30_000 },
    );
    await expect(row, "and the new title").toContainText(`Works at the desk ${tag}`);
    const face = row.locator("xpath=..").locator("[data-shape]").first();
    await expect(face).toHaveAttribute("data-shape", shape);
    const yaml = readFileSync(join(devHermesHome, "profiles", profileName, "profile.yaml"), "utf8");
    expect(yaml, "Hermes keeps the name and the look").toContain(`Desk renamed ${tag}`);
    expect(yaml).toContain(`shape: ${shape}`);

    // The model, a tool family, a skill and a connection (an MCP server) change in the window too.
    const config = () =>
      readFileSync(join(devHermesHome, "profiles", profileName, "config.yaml"), "utf8");
    const pill = page.locator("main section button").first();
    await expect(pill).toContainText(/\S/, { timeout: 60_000 });
    await pill.click();
    await page.locator("dialog[open]").getByRole("radio", { name: "Novogent Fake 2" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0, { timeout: 30_000 });
    await expect
      .poll(config, { message: "Hermes keeps the new model" })
      .toContain("novogent-fake-2");

    await page.goto(new URL(`/bots/${id}/abilities`, stack.web).href);
    const switches = [
      page.locator("li[data-tool='todo'] [role='switch']"),
      page.locator("section[aria-labelledby='skills-title'] [role='switch']").first(),
    ];
    for (const each of switches) {
      await expect(each).toHaveAttribute("aria-checked", "true", { timeout: 60_000 });
      await each.click();
      await expect(each).toHaveAttribute("aria-checked", "false");
      await expect(each).not.toHaveAttribute("aria-busy", "true", { timeout: 30_000 });
    }
    await page.reload();
    for (const each of switches)
      await expect(each, "Hermes keeps the switch").toHaveAttribute("aria-checked", "false", {
        timeout: 60_000,
      });

    const connection = `desk-connection-${tag}`;
    await page.goto(new URL(`/bots/${id}/connections?add=address`, stack.web).href);
    await page.locator("#connection-address").fill("http://localhost:9/mcp");
    await page.locator("#connection-name").fill(connection);
    await page.locator("#connection-name").press("Enter");
    await expect(page).toHaveURL(new RegExp(`connection=${connection}$`), { timeout: 60_000 });
    await expect.poll(config, { message: "Hermes keeps the connection" }).toContain(connection);
    await page.getByRole("switch").click();
    await expect(page.getByRole("switch")).toHaveAttribute("aria-checked", "false", {
      timeout: 30_000,
    });
    await page.reload();
    await expect(page.getByRole("switch"), "Hermes keeps it off").toHaveAttribute(
      "aria-checked",
      "false",
      { timeout: 60_000 },
    );
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: id }, cookies, 300_000).catch(() => undefined);
  }
});

test("a Bot made in the window from a template or by chat answers its first turns as the Bot it was made to be", async ({
  stack,
  owner,
}) => {
  test.setTimeout(480_000);
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const made: string[] = [];
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await expect(page.locator("a[data-roster-link]").first()).toBeVisible({ timeout: 60_000 });
    const composer = page.locator("#composer");
    const replies = page.getByRole("log").locator("article");
    const settled = () =>
      expect(page.getByRole("log").locator('article[aria-busy="true"]')).toHaveCount(0, {
        timeout: 60_000,
      });
    // The fake model quotes the line of the Bot's instructions that holds the word.
    const recall = async (word: string, quoted: string | RegExp) => {
      await settled();
      await composer.fill(`What do you know about ${word}? [[scenario: recall ${word}]]`);
      await composer.press("Enter");
      await expect(replies.filter({ hasText: quoted })).toBeVisible({ timeout: 120_000 });
    };

    await page.goto(new URL("/bots/new?start=researcher", stack.web).href);
    const nameField = page.locator("main form input").first();
    await expect(nameField).not.toHaveValue("", { timeout: 60_000 });
    await nameField.fill(`Wren ${tag}`);
    await page.locator('main button[type="submit"]').click();
    made.push((await createdChat(page, stack, cookies, `wren-${tag}`)).id);
    await recall("disagree", "I remember: - When sources disagree or you are unsure");
    await recall("arxiv", /I remember: .*arxiv/i);

    await page.goto(new URL("/bots/new", stack.web).href);
    await page.locator('main button[name="by-chat"]').click({ timeout: 60_000 });
    const { id } = await createdChat(page, stack, cookies);
    made.push(id);
    await expect(page.locator("[data-setup]"), "it asks what it should do").toBeVisible({
      timeout: 60_000,
    });
    const name = `Lark ${tag}`;
    const word = `ink${tag}`;
    await composer.fill(`Plan my week [[scenario: set-up ${name}|Plans the week|${word}]]`);
    await composer.press("Enter");
    await expect(page.locator('[data-event="setup"]').filter({ hasText: name })).toBeVisible({
      timeout: 120_000,
    });
    const row = page.locator(`a[data-roster-link="${id}"]`).filter({ visible: true }).first();
    await expect(row, "the Bot list in the window shows the name it gave itself").toContainText(
      name,
      { timeout: 60_000 },
    );
    await recall(word, `I remember: You are ${name}. You sign every note with ${word}.`);
  } finally {
    for (const id of made)
      await rpc(stack, "botAdmin/delete", { botId: id }, cookies, 300_000).catch(() => undefined);
  }
});

test("a call in the window goes on while the window is hidden, and voice notes go both ways there", async ({
  stack,
  owner,
}) => {
  test.setTimeout(480_000);
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `desk-voice-${tag}`;
  const id = await createBot(
    stack,
    { profileName, name: `Desk voice ${tag}`, hue: 30, role: "", soul: "" },
    cookies,
  );
  // Hermes's own audio routes with the stand-in engine, as in voice-hermes.spec.ts.
  const voice = giveFakeVoice(profileName);
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await pageMicrophone(page);
    await expect(
      page.locator(`a[data-roster-link="${id}"]`).filter({ visible: true }).first(),
    ).toBeVisible({ timeout: 60_000 });
    await page.goto(new URL(`/bots/${id}`, stack.web).href);
    await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
    const log = page.getByRole("log");
    const words = `Desk call ${tag}`;
    voice.hear(words);
    const received = receivedVoiceBytes(page, id);
    await page.locator("#chat-call").click();
    const surface = page.locator("dialog[data-phase]");
    // Hide mid-sentence so the microphone must keep collecting samples in the background.
    await expect(surface).toHaveAttribute("data-phase", "hearing", {
      timeout: 30000,
    });
    const reopen = await hideCompany(shell, page);
    await expect
      .poll(received, {
        message: "Hermes heard the turn and the answer is said while the window is hidden",
        timeout: 120_000,
      })
      .toBeGreaterThan(0);
    await page.waitForTimeout(16_000);
    await reopen();
    await expect(surface, "the call is still on when the window is back").toBeVisible();
    await surface.locator('[data-call-control="end"]').click();
    await expect(surface).toHaveCount(0, { timeout: 30_000 });
    await expect(log.locator('[data-role="user"]').filter({ hasText: words })).toHaveCount(1, {
      timeout: 60_000,
    });
    await expect(
      log.locator("article").filter({ hasText: "live spoken conversation" }),
    ).toHaveCount(1);

    await expect(log.locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 120_000 });
    voice.hear(`Send me a voice note [[scenario: voice-note Desk morning ${tag}]]`);
    await page.locator('[data-voice="dictate"]').click();
    const panel = page.locator('[role="group"]:has([data-voice="dictate-done"])');
    await expect(panel.locator(".tabular-nums")).toHaveText("0:01", { timeout: 30_000 });
    await panel.locator('[data-voice="send-note"]').click();
    await expect(
      log
        .locator('[data-role="user"]')
        .filter({ hasText: "Send me a voice note" })
        .locator("[data-voice-note]"),
      "the person's voice note",
    ).toBeVisible({ timeout: 60_000 });
    const theirs = log
      .locator("article")
      .filter({ hasText: "Here is a voice note." })
      .locator("[data-voice-note]");
    await expect(theirs, "the Bot's recording").toBeVisible({ timeout: 120_000 });
    await theirs.locator("button").click();
    await expect(theirs).toHaveAttribute("data-voice-note", "playing", { timeout: 30_000 });
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: id }, cookies, 300_000).catch(() => undefined);
  }
});

test("a running reply takes a change of course, a message at its next step, a queued one and Stop; a reply's files show", async ({
  stack,
  owner,
}) => {
  const cookies = (await owner.session()).cookies;
  await rpc(stack, "bots/stop", { botId: fixtures.ada }, cookies);
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
    timeout: 60_000,
  });
  await page.goto(new URL(`/bots/${fixtures.ada}`, page.url()).href);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  const log = page.getByRole("log");
  const live = log.locator('article[aria-busy="true"]');
  const bubble = (text: string) => log.locator('[data-role="user"]').filter({ hasText: text });
  const tag = () => Math.random().toString(36).slice(2, 8);
  const longTurn = async () => {
    await composer.fill(`Desktop flow ${tag()} [[scenario: long]]`);
    await composer.press("Enter");
    await expect(live).toContainText("A long reply", { timeout: 60_000 });
  };

  // Enter changes course by default (ada leaves Hermes's busy-input setting at its default).
  await longTurn();
  const correction = `Make it short ${tag()}`;
  await composer.fill(correction);
  await composer.press("Enter");
  await expect(bubble(correction)).toHaveAttribute("data-pending", "redirected", {
    timeout: 30_000,
  });
  await expect(log.locator("article").filter({ hasText: `Fake reply: ${correction}` })).toBeVisible(
    { timeout: 60_000 },
  );
  await expect(live).toHaveCount(0, { timeout: 60_000 });

  // The send menu adds a message at the next step; Alt+Enter queues one, which can be taken back.
  await longTurn();
  const steer = `Add a summary ${tag()}`;
  await composer.fill(steer);
  await page.locator("#chat-send-menu").click();
  await page.locator('[data-how="steer"]').click();
  await expect(bubble(steer)).toHaveAttribute("data-pending", "steered", { timeout: 30_000 });
  const queued = `Never mind ${tag()}`;
  await composer.fill(queued);
  await composer.press("Alt+Enter");
  const takeBack = bubble(queued).locator('button[name="take-back"]');
  await expect(takeBack).toBeVisible({ timeout: 30_000 });
  await takeBack.click();
  await expect(bubble(queued)).toHaveCount(0, { timeout: 30_000 });
  await expectWritten(composer, queued);

  // Stop needs an empty field.
  await composer.fill("");
  await page.locator("#chat-stop").click();
  await expect(live).toHaveCount(0, { timeout: 30_000 });

  // A reply's files: the picture shows in place and the sheet is a card, as in the browser.
  const folder = join(workingFolder(), "novogent-scratch");
  mkdirSync(folder, { recursive: true });
  const picture = join(folder, "desktop-picture.png");
  const sheet = join(folder, `desktop-sheet-${tag()}.csv`);
  writeFileSync(picture, Buffer.from(ONE_PIXEL_PNG, "base64"));
  writeFileSync(sheet, "a,b\n1,2\n");
  await composer.fill(`Send it [[scenario: deliver ${picture} ${sheet}]]`);
  await composer.press("Enter");
  const card = log.locator(`[data-file="${basename(sheet)}"]`);
  await expect(card).toBeVisible({ timeout: 60_000 });
  const reply = log
    .locator("article")
    .filter({ has: page.locator(`[data-file="${basename(sheet)}"]`) });
  await expect(reply.locator("img")).toBeVisible({
    timeout: 30_000,
  });
  rmSync(sheet);
});

test("a chat exports from the window as a file named after it", async () => {
  const app = await launch(shellData, "en");
  shell = app;
  const page = await app.firstWindow();
  await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
    timeout: 60_000,
  });
  await page.goto(new URL(`/bots/${fixtures.ada}`, page.url()).href);
  const composer = page.locator("#composer");
  await expect(composer).toBeVisible({ timeout: 60_000 });
  const words = `Desktop export ${randomUUID().slice(0, 8)}`;
  await composer.fill(words);
  await composer.press("Enter");
  await expect(page.getByRole("log")).toContainText(`Fake reply: ${words}`, { timeout: 60_000 });
  // The window hands the file to Electron's download, which asks the person where to save it; the
  // test answers in the main process, as the save dialog would.
  const saved = join(mkdtempSync(join(tmpdir(), "novogent-export-")), "export.md");
  scratch.push(dirname(saved));
  await app.evaluate(({ BrowserWindow }, target) => {
    BrowserWindow.getAllWindows()[0]?.webContents.session.once("will-download", (_event, item) => {
      const record = (state: string) =>
        Object.assign(globalThis, { novogentDownload: { name: item.getFilename(), state } });
      record("started");
      item.setSavePath(target);
      item.once("done", (_done, state) => record(state));
    });
  }, saved);
  await page.locator("#chat-menu").click();
  await page.locator('[data-item="export"]').click();
  await page.locator('[data-export="save"]').click();
  const download = () =>
    app.evaluate(
      () =>
        (globalThis as { novogentDownload?: { name: string; state: string } }).novogentDownload ??
        null,
    );
  await expect.poll(download, { timeout: 30_000 }).toMatchObject({ state: "completed" });
  expect((await download())?.name).toMatch(/^.+ - .+\.md$/);
  expect(readFileSync(saved, "utf8")).toContain(words);
});

async function openWorkspace(page: Page) {
  // The list stays open once pressed, so a second press would fold it.
  const more = page.locator('[data-rail] [data-menu="rail-more"]');
  await expect(more).toBeVisible({ timeout: 60_000 });
  if ((await more.getAttribute("aria-expanded")) !== "true") await more.click();
  await page.locator('[data-rail-more="/company"]').click();
}

test("the operating policy in the window: the sidebar opens it, a change that holds sends saves, and the change log undoes it", async ({
  stack,
  owner,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const { policy: before } = await policyNow(stack, cookies);
  shell = await launch(shellData, "en");
  const page = await shell.firstWindow();
  try {
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    // The window restores the last test's size once it shows; the rail needs a wide one.
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await openWorkspace(page);
    await page.locator("main a#company-policy").click();
    const form = page.locator("form#policy");
    // The wide page shows one part of the policy at a time.
    await form.locator('[data-group="closed"]').click();
    const topic = form.locator('li#topic-account-health [role="switch"]');
    await expect(topic).toBeEnabled({ timeout: 60_000 });
    await shoot(shell, page, info, "company-policy", "en", { widths: [1280] });
    await topic.click();
    await form.locator('[data-group="safety"]').click();
    const hold = page.locator('#hold-sends [role="switch"]');
    await expect(hold).toHaveAttribute("aria-checked", "true");
    await hold.focus();
    await page.keyboard.press("Space");
    await expect(hold).toHaveAttribute("aria-checked", "false");
    // The wide page saves from beside its title, outside the form.
    const save = page.locator('button[type="submit"][form="policy"]');
    await save.click();
    await expect(save, "the saved policy is the form's new start").toBeDisabled({
      timeout: 60_000,
    });
    expect((await policyNow(stack, cookies)).policy).toMatchObject({ holdSends: false });
    await form.locator('a[href="/settings/changes"]').first().click();
    const changes = page.locator('main li[id^="change-"]');
    await changes.first().locator("button").click();
    await expect(changes.nth(1).locator("button"), "the change is undone").toHaveCount(0, {
      timeout: 60_000,
    });
    expect((await policyNow(stack, cookies)).policy).toEqual(before);
  } finally {
    await restorePolicy(stack, cookies, before);
  }
});

test("an escalation reaches a native note with answer buttons, and a button answers it with the window hidden", async ({
  stack,
  owner,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `arbiter-${tag}`;
  const bot = await createBot(
    stack,
    { profileName, name: `Arbiter ${tag}`, hue: 200, role: "", soul: "" },
    cookies,
  );
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    // The window learns which escalations already wait before it tells about new ones.
    const firstLoad = page.waitForResponse(/\/rpc\/company\/waiting/, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await firstLoad;
    await shell.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.hide());

    const title = `Desktop decision ${tag}?`;
    await rpc(
      stack,
      "bots/send",
      { botId: bot, text: `[[scenario: escalate ${title}|30]]` },
      cookies,
    );
    const decisionId = async (): Promise<string | null> => {
      const found = await rpc(stack, "company/decisions", { query: title, limit: 5 }, cookies);
      const list =
        typeof found === "object" && found !== null && "decisions" in found ? found.decisions : [];
      const first: unknown = Array.isArray(list) ? list[0] : undefined;
      return typeof first === "object" && first !== null && "id" in first ? String(first.id) : null;
    };
    await expect.poll(decisionId, { timeout: 120_000 }).not.toBeNull();
    const id = String(await decisionId());
    if (session.recording) {
      await expect
        .poll(() => session.shown().find((note) => note.body.includes(title)), { timeout: 60_000 })
        .toMatchObject({
          summary: expect.stringContaining(`Arbiter ${tag}`),
          actions: expect.arrayContaining([
            expect.objectContaining({ label: "Renew for a year" }),
            expect.objectContaining({ label: "Move to a cheaper host" }),
          ]),
        });
      const note = session.shown().find((each) => each.body.includes(title));
      const button = note?.actions.find((action) => action.label === "Move to a cheaper host");
      if (!note || !button) throw new Error("The decision's note has no second button.");
      await info.attach("decision note", {
        body: JSON.stringify(note, null, 2),
        contentType: "application/json",
      });
      session.press(note.id, button.key);
      await expect
        .poll(
          async () => {
            const view = await rpc(stack, "company/decision", { id }, cookies);
            return typeof view === "object" && view !== null && "choice" in view
              ? view.choice
              : null;
          },
          { timeout: 60_000, message: "the button answers the escalation" },
        )
        .toBe("2");
      expect(
        await shell.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible()),
        "the answer needs no window",
      ).toBe(false);
    } else {
      unreached(
        info,
        "decision-note",
        "notes and their buttons are read from the notification service on a Linux recording session only",
      );
    }
  } finally {
    await shell?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
  unreached(
    info,
    "decision-note-os",
    "the notification servers of macOS and Windows; the Linux stand-in server sends the button press as the desktop does",
  );
});

test("a budget set in the window tells at its warning share and stops the Bot at its limit, each in a native note", async ({
  stack,
  owner,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `tally-${tag}`;
  // The fake model costs $0.04 a turn: the warning at $0.06 comes on the second, the stop on the third.
  const limit = "0.12";
  const bot = await createBot(
    stack,
    { profileName, name: `Tally ${tag}`, hue: 90, role: "", soul: "" },
    cookies,
  );
  const spent = async (): Promise<{ spent: number; stoppedBy: unknown }> => {
    const state = await rpc(stack, "budget/state", undefined, cookies);
    const bots = typeof state === "object" && state !== null && "bots" in state ? state.bots : [];
    const mine: unknown = Array.isArray(bots)
      ? bots.find(
          (each: unknown) =>
            typeof each === "object" && each !== null && "botId" in each && each.botId === bot,
        )
      : undefined;
    return typeof mine === "object" && mine !== null && "spent" in mine && "stoppedBy" in mine
      ? { spent: Number(mine.spent), stoppedBy: mine.stoppedBy }
      : { spent: 0, stoppedBy: null };
  };
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await openWorkspace(page);
    await page.locator("main a#company-budget").click();
    const row = page.locator(`[id="budget-bot-${bot}"]`);
    await row.locator('[data-action="edit-budget"]').click();
    // The wide page edits a budget in a panel beside the table, a phone in a sheet.
    const editor = page.locator("form[data-budget-editor]");
    await editor.locator('input[name="limit"]').fill(limit);
    await editor.locator('input[name="warn"]').fill("50");
    await editor.locator('button[type="submit"]').click();
    await expect(row.locator('[role="meter"]')).toBeVisible({ timeout: 30_000 });
    await shoot(shell, page, info, "company-budget", "en", { widths: [1280] });
    await shell.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.hide());

    // Spend can show at the limit a moment before the stop is recorded; a turn sent then is
    // refused and costs nothing, so the stop is what arrives.
    for (let turn = 1; turn <= 5; turn += 1) {
      const before = await spent();
      if (before.stoppedBy) break;
      await rpc(
        stack,
        "bots/send",
        { botId: bot, text: `Desktop budget turn ${turn}` },
        cookies,
      ).catch((error: unknown) => {
        if (!(error instanceof Refused && error.code === "BUDGET_STOPPED")) throw error;
      });
      await expect
        .poll(
          async () => {
            const now = await spent();
            return now.spent > before.spent || Boolean(now.stoppedBy);
          },
          { timeout: 60_000, message: "the turn's cost is read, or the stop" },
        )
        .toBe(true);
    }
    expect((await spent()).stoppedBy, "the budget stopped the Bot").toBe("bot");
    if (session.recording) {
      const mine = () =>
        session
          .shown()
          .filter((note) => note.summary.includes(`Tally ${tag}`) && note.body.includes("$0.12"));
      await expect.poll(() => mine().length, { timeout: 60_000 }).toBeGreaterThanOrEqual(2);
      await info.attach("budget notes", {
        body: JSON.stringify(mine(), null, 2),
        contentType: "application/json",
      });
    } else {
      unreached(
        info,
        "budget-note",
        "notes are read from the notification service on a Linux recording session only",
      );
    }
  } finally {
    await shell?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
    await rpc(stack, "budget/set", { team: null, botId: bot, limitCents: null }, cookies).catch(
      () => undefined,
    );
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
  unreached(
    info,
    "budget-note-click",
    "the stand-in notification service does not send a click back",
  );
});

test("a goal and its project are set in the window, the Hub and the week's scorecard show it, and the organization chart reads there", async ({
  stack,
  owner,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const title = `Desktop goal ${tag}`;
  const project = `Desktop project ${tag}`;
  let goalId: string | undefined;
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await openWorkspace(page);
    await page.locator("main a#company-goals").click();
    await page.locator('main [data-action="add-goal"]').first().click();
    const sheet = page.locator("dialog[open]");
    await sheet.locator('input[name="title"]').fill(title);
    // English notation in an English window: "1,500" is fifteen hundred.
    await sheet.locator('input[name="target"]').fill("1,500");
    await sheet.locator('input[name="unit"]').fill("customers");
    await sheet.locator('input[name="source"]').fill(`sales/customers-${tag}.md`);
    await sheet.locator('button[type="submit"]').click();
    await expect(sheet).toHaveCount(0, { timeout: 30_000 });
    const state = await rpc(stack, "goals/state", undefined, cookies);
    const goals: unknown[] =
      typeof state === "object" && state !== null && "goals" in state && Array.isArray(state.goals)
        ? state.goals
        : [];
    const saved = goals.find(
      (each): each is { id: string; target: number } =>
        typeof each === "object" && each !== null && "title" in each && each.title === title,
    );
    goalId = saved?.id;
    expect(saved?.target, "the window saved the goal with its target").toBe(1_500);
    const card = page.locator(`#goal-${goalId}`);
    await card.locator('[data-action="add-project"]').click();
    await sheet.locator('input[name="project"]').fill(project);
    await sheet.locator('button[type="submit"]').click();
    await expect(card).toContainText(project, { timeout: 30_000 });
    await shoot(shell, page, info, "company-goals", "en", { widths: [1280] });

    // Company opens on the Hub: the month's spend, where the Bots stand and how the goal is going.
    await openWorkspace(page);
    await expect(page.locator("section#hub-now")).toHaveAttribute("aria-busy", "false", {
      timeout: 60_000,
    });
    await expect(page.locator("a#company-spend")).toBeVisible();
    const going = page.locator(`section#hub-going a[data-goal="${goalId}"]`);
    await expect(going).toContainText(title, { timeout: 30_000 });
    await expect(going).toContainText("1,500");
    await shoot(shell, page, info, "company-hub", "en", { widths: [1280] });
    await going.click();
    await expect(page.locator(`#goal-${goalId}`)).toBeVisible({ timeout: 30_000 });

    await openWorkspace(page);
    await page.locator("main a#company-organization").click();
    await expect(page.locator('#organization-chart [data-member^="person:"]').first()).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      page.locator(`#organization-chart [data-member="bot:${fixtures.ada}"]`),
    ).toBeVisible();
    await shoot(shell, page, info, "company-organization", "en", { widths: [1280] });

    // Reports: who writes the reviews, and this week's scorecard with the goal at the top.
    await openWorkspace(page);
    await page.locator("main a#company-reports").click();
    await expect(selectNamed(page, "review-bot")).toBeVisible({ timeout: 30_000 });
    await expect(page.locator(`#scorecard-line-${goalId}`)).toBeVisible({ timeout: 30_000 });
    await shoot(shell, page, info, "company-scorecard", "en", { widths: [1280] });
  } finally {
    if (goalId) await rpc(stack, "goals/archive", { id: goalId }, cookies).catch(() => undefined);
  }
});

test("a 300 MB file uploads in the window through dropped connections and shows in its folder", async ({
  stack,
}, info) => {
  const folder = `desktop-files-${Date.now().toString(36)}`;
  const here = join(workingFolder(), folder);
  const files = mkdtempSync(join(tmpdir(), "novogent-desktop-files-"));
  scratch.push(files);
  mkdirSync(here);
  try {
    const name = `big-${folder}.bin`;
    const source = join(files, name);
    const hash = writeRandomFile(source, 300 * 1024 * 1024);
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await page.locator('[data-rail] a[href="/files"]').click();
    await page.locator(`[data-entry="${folder}"] a`).click();
    await expect(page.locator("#files-empty")).toBeVisible({ timeout: 60_000 });
    await uploadThroughDrops(page, source, name);
    await expect(page.locator(`[data-entry="${folder}/${name}"]`)).toBeVisible({ timeout: 30_000 });
    expect(await sha256Of(join(here, name)), "the uploaded file holds the same bytes").toBe(hash);
    await shoot(shell, page, info, "files-uploaded", "en", { widths: [1280] });
  } finally {
    rmSync(here, { recursive: true, force: true });
  }
});

test("a card opened for a Bot moves on the Board in the window as the Bot works it, without a reload", async ({
  stack,
  owner,
}, info) => {
  const cookies = (await owner.session()).cookies;
  let id: string | undefined;
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await page.locator('[data-rail] a[href="/board"]').click();
    await expect(page.locator("#board, #board-empty").first()).toBeVisible({ timeout: 60_000 });

    const created: unknown = await rpc(
      stack,
      "board/create",
      {
        title: `Desktop card ${Date.now().toString(36)}`,
        body: "Write two lines for the launch post.",
        botId: fixtures.bora,
        goalMode: false,
      },
      cookies,
      60_000,
    );
    if (typeof created !== "object" || created === null || !("id" in created))
      throw new Error("board/create answered no card");
    id = String(created.id);
    const tile = (status: string) =>
      page.locator(`#board section[data-column="${status}"] [id="card-${id}"]`);
    await expect(tile("running"), "the Bot picked the card up").toBeVisible({ timeout: 90_000 });
    await expect(tile("done"), "the Bot finished the card").toBeVisible({ timeout: 90_000 });
    await shoot(shell, page, info, "board-done", "en", { widths: [1280] });
    await tile("done").click();
    await expect(page.locator("#card-standing [data-status]")).toHaveAttribute(
      "data-status",
      "done",
      { timeout: 30_000 },
    );
  } finally {
    if (id) await rpc(stack, "board/move", { id, to: "archived" }, cookies).catch(() => undefined);
  }
});

test("a connection a Bot adds in the window's chat takes the key typed into its card, and the Passwords page shows the key without it", async ({
  stack,
  owner,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const clean = async () => {
    await rpc(
      stack,
      "connections/remove",
      { botId: fixtures.bora, connection: NOTES_CONNECTION },
      cookies,
    ).catch(() => undefined);
    await rpc(
      stack,
      "passwords/removeKey",
      { botId: fixtures.bora, name: NOTES_KEY },
      cookies,
    ).catch(() => undefined);
  };
  await clean();
  try {
    const key = newNotesKey();
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.bora}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    await page.locator(`a[href="/bots/${fixtures.bora}"]`).first().click();
    await expect(page).toHaveURL(`${stack.web}/bots/${fixtures.bora}`);
    const log = page.getByRole("log");
    await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
    await expect(log).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
    await page
      .locator("#composer")
      .fill(`Connect my notes [[scenario: connect ${NOTES_CONNECTION}]]`);
    await page.locator("#composer").press("Enter");
    const field = log.locator(`#connect-${NOTES_CONNECTION}-${NOTES_KEY}`);
    await expect(field).toBeVisible({ timeout: 90_000 });
    await shoot(shell, page, info, "chat-connect-card", "en", { widths: [1280] });
    await field.fill(key);
    // Enter answers the connection's row; Hermes connects it and closes the card on its own.
    await field.press("Enter");
    await expect(
      log.locator("p[role='status']").filter({ hasText: "1 of 1 connected" }).last(),
    ).toBeVisible({ timeout: 60_000 });
    await expect(
      log.locator("article").filter({ hasText: "The connection says:" }).last(),
    ).toBeVisible({ timeout: 90_000 });
    await expect
      .poll(notesConnectionSeen, {
        message: "the connection was called with the key typed",
        timeout: 60_000,
      })
      .toContain(sha256Text(key));
    expect(storedNotesKeyHash("bora"), "bora's credential store holds the key").toBe(
      sha256Text(key),
    );
    const history = JSON.stringify(
      await rpc(stack, "bots/history", { botId: fixtures.bora }, cookies),
    );
    expect(history.includes(key), "the chat history holds the key").toBe(false);

    await page.goto(`${stack.web}/bots/${fixtures.bora}/connections`);
    await expect(
      page.locator(`main a[href$="connection=${NOTES_CONNECTION}"]`).first(),
    ).toBeVisible({
      timeout: 60_000,
    });
    await page.goto(`${stack.web}/bots/${fixtures.bora}/passwords`);
    const row = page.locator(`#bot-keys-list li[data-key="${NOTES_KEY}"]`);
    await expect(row).toContainText(NOTES_CONNECTION, { timeout: 60_000 });
    expect((await page.content()).includes(key), "the Passwords page shows the key").toBe(false);
    await shoot(shell, page, info, "passwords-keys", "en", { widths: [1280] });
  } finally {
    await clean();
  }
});

test("a Bot's login step reaches a native note, the window's card takes the computer over and hands it back, and the Bot carries on", async ({
  stack,
  owner,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `steward-${tag}`;
  const name = `Steward ${tag}`;
  const step = `Sign in to the desk site ${tag}`;
  const bot = await createBot(stack, { profileName, name, hue: 140, role: "", soul: "" }, cookies);
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    // The window learns which requests already wait before it tells about new ones.
    const firstLoad = page.waitForResponse(/\/rpc\/company\/waiting/, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await firstLoad;
    await resize(shell, page, 1280);
    await shell.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.hide());

    await rpc(
      stack,
      "bots/send",
      { botId: bot, text: `Please sign in [[scenario: takeover ${step}]]` },
      cookies,
    );
    const askId = async (): Promise<string | null> => {
      const status = await rpc(stack, "computer/status", { botId: bot }, cookies);
      const ask =
        typeof status === "object" && status !== null && "ask" in status ? status.ask : null;
      return typeof ask === "object" && ask !== null && "id" in ask ? String(ask.id) : null;
    };
    await expect.poll(askId, { timeout: 120_000 }).not.toBeNull();
    const id = String(await askId());
    if (session.recording) {
      await expect
        .poll(() => session.shown().find((note) => note.body.includes(step)), { timeout: 60_000 })
        .toMatchObject({
          summary: expect.stringContaining(name),
          body: `Needs you on its computer: ${step}`,
        });
      const note = session.shown().find((each) => each.body.includes(step));
      if (!note) throw new Error("The request's note is missing.");
      await info.attach("takeover note", {
        body: JSON.stringify(note, null, 2),
        contentType: "application/json",
      });
      // Opening the note brings the window to the Bot's chat, where its card waits.
      session.press(note.id, "default");
      await expect(page).toHaveURL(`${stack.web}/bots/${bot}`, { timeout: 30_000 });
    } else {
      unreached(
        info,
        "takeover-note",
        "notes are read from the notification service on a Linux recording session only",
      );
      await shell.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
      await page.goto(`${stack.web}/bots/${bot}`);
    }
    const log = page.getByRole("log");
    const card = log.locator(`section[data-event="takeover"][data-decision="${id}"]`);
    // Hermes runs a Bot's computer on Linux hosts only; elsewhere nobody can take it over.
    const computer = await rpc(stack, "computer/status", { botId: bot }, cookies);
    if (
      !(
        typeof computer === "object" &&
        computer !== null &&
        "supported" in computer &&
        computer.supported === true
      )
    ) {
      await expect(card).toHaveAttribute("data-state", "unavailable", { timeout: 60_000 });
      await expect(card).toContainText(step);
      unreached(
        info,
        "takeover-card",
        "Hermes runs a Bot's computer on Linux hosts only, and this run's development Hermes is on another",
      );
      return;
    }
    await expect(card).toHaveAttribute("data-state", "off", { timeout: 60_000 });
    await expect(card).toContainText(step);
    await shoot(shell, page, info, "takeover-card", "en", { widths: [1280] });

    await card.locator('[data-takeover-action="turn-on"]').click();
    const viewer = page.locator("dialog[data-live-viewer]");
    await expect(viewer).toHaveAttribute("data-control", "you", { timeout: 180_000 });
    await expect(viewer.locator("[data-computer-ask]")).toContainText(step);
    await shoot(shell, page, info, "takeover-viewer", "en", { widths: [1280] });
    await viewer.locator('[data-computer-action="give-back"]').click();
    await expect(viewer).toHaveCount(0, { timeout: 30_000 });
    await expect
      .poll(async () => JSON.stringify(await rpc(stack, "bots/history", { botId: bot }, cookies)), {
        timeout: 120_000,
        message: "the Bot carries on after the hand-back",
      })
      .toContain(`Back on my computer after \\"${step}\\". Carrying on from there.`);
    await page.goto(`${stack.web}/bots/${bot}`);
    await expect(card).toHaveAttribute("data-state", "handed-back", { timeout: 60_000 });
    await expect(log.getByText("Carrying on from there.").last()).toBeVisible({ timeout: 60_000 });
  } finally {
    await shell?.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.show());
    await rpc(stack, "computer/stop", { botId: bot, force: true }, cookies, 120_000).catch(
      () => undefined,
    );
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
  unreached(
    info,
    "takeover-note-os",
    "the notification servers of macOS and Windows; the Linux stand-in server sends the click as the desktop does",
  );
});

test("an entry corrected on the window's memory page is what the Bot answers with on its next turn", async ({
  stack,
  owner,
}, info) => {
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const profileName = `quill-${tag}`;
  // A word no other line of the Bot's instructions holds, so the fake model quotes only the entry.
  const project = `heron${tag}`;
  const before = `The supplier call for ${project} is on Mondays.`;
  const after = `The supplier call for ${project} moved to Wednesdays at 11:00.`;
  const bot = await createBot(
    stack,
    { profileName, name: `Quill ${tag}`, hue: 260, role: "", soul: "" },
    cookies,
  );
  try {
    const memories = join(devHermesHome, "profiles", profileName, "memories");
    mkdirSync(memories, { recursive: true });
    writeFileSync(join(memories, "MEMORY.md"), before);
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.bora}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    const log = page.getByRole("log");
    const ask = async () => {
      await page.goto(`${stack.web}/bots/${bot}`);
      await expect(page.locator("#composer")).toBeVisible({ timeout: 60_000 });
      await expect(log).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
      await expect(log.locator('article[aria-busy="true"]')).toHaveCount(0, { timeout: 60_000 });
      await page.locator("#composer").fill(`When is the call? [[scenario: recall ${project}]]`);
      await page.locator("#composer").press("Enter");
    };
    await ask();
    await expect(log.locator("article").filter({ hasText: `I remember: ${before}` })).toBeVisible({
      timeout: 120_000,
    });

    await page.goto(`${stack.web}/bots/${bot}/memory`);
    const entry = page.locator("[data-memory-entry]").filter({ hasText: project });
    await expect(entry).toBeVisible({ timeout: 60_000 });
    await entry.click();
    const editor = page.locator('textarea[id^="memory-"]');
    await expect(editor).toBeFocused();
    await editor.fill(after);
    // Under the test display the window reports no fine pointer, so Enter starts a new line; Save saves.
    await page.locator("li form button[type='submit']").click();
    await expect(editor).toHaveCount(0);
    await expect(
      page.locator("[data-memory-entry]").filter({ hasText: "Wednesdays" }),
    ).toBeVisible();

    await ask();
    await expect(log.locator("article").filter({ hasText: `I remember: ${after}` })).toBeVisible({
      timeout: 120_000,
    });
    await shoot(shell, page, info, "memory-corrected-answer", "en", { widths: [1280] });
  } finally {
    await rpc(stack, "botAdmin/delete", { botId: bot }, cookies, 300_000).catch(() => undefined);
  }
});

test("in the window: a link brings text to a chat, a message is pinned, two chats sit side by side, a reply draws maths, a diagram and a live page, and the routine calendar shows", async ({
  stack,
  owner,
}) => {
  test.setTimeout(300_000);
  const cookies = (await owner.session()).cookies;
  const tag = Date.now().toString(36);
  const bot = fixtures.bora;
  const routine = `Smoke calendar ${tag}`;
  const folder = join(workingFolder(), "novogent-scratch");
  mkdirSync(folder, { recursive: true });
  writeFileSync(
    join(folder, `desktop-card-${tag}.html`),
    `<!doctype html><html><head><title>Card</title></head><body>
<button data-hermes-send="card ping ${tag}">Ping</button></body></html>`,
  );
  const made = (await rpc(
    stack,
    "routines/create",
    {
      botId: bot,
      name: routine,
      when: { kind: "time", hour: 3, minute: 15, days: [1, 3, 5] },
      timezone: "Europe/Istanbul",
      from: { kind: "own", instruction: `${routine}: say hello in one line.` },
    },
    cookies,
    60_000,
  )) as { id: string };
  try {
    shell = await launch(shellData, "en");
    const page = await shell.firstWindow();
    await page.waitForURL(`${stack.web}/**`, { timeout: 60_000 });
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });
    await resize(shell, page, 1280);
    const composer = page.locator("#composer");
    const log = page.getByRole("log");

    // A link the system hands to the running app.
    const brought = `From a link ${tag}`;
    await shell.evaluate(
      ({ app }, link) => app.emit("second-instance", {}, ["novogent", link], "/"),
      `novogent://bots/${bot}?text=${encodeURIComponent(brought)}`,
    );
    await page.waitForURL(`${stack.web}/bots/${bot}**`, { timeout: 30_000 });
    await expectWritten(composer, brought, { timeout: 60_000 });
    await expect(page).not.toHaveURL(/[?&]text=/);
    await composer.fill("");

    // A pinned message shows in the pins panel.
    await expect(log).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });
    const asked = `pin ${tag}`;
    await composer.fill(asked);
    await composer.press("Enter");
    const reply = log.locator("article", { hasText: `Fake reply: ${asked}` });
    await expect(reply).toBeVisible({ timeout: 60_000 });
    await reply.getByRole("button", { name: /^Pin$/ }).click({ timeout: 60_000 });
    await expect(reply.getByRole("button", { name: /^Unpin$/ })).toBeVisible({ timeout: 30_000 });
    await page.locator("#chat-menu").click();
    await page.locator('[data-item="pins"]').click();
    const panel = page.locator('aside[data-chat-panel="pins"]');
    await expect(panel.locator("[data-pin]", { hasText: `Fake reply: ${asked}` })).toBeVisible();
    await panel.locator("[data-close-panel]").click();
    await reply.getByRole("button", { name: /^Unpin$/ }).click();

    // Maths, a diagram and a live page whose button sends a turn.
    const rich = `rich ${tag}`;
    await composer.fill(
      `${rich} $E=mc^2$\n\n\`\`\`mermaid\ngraph TD; A-->B\n\`\`\`\n\n::preview{file="novogent-scratch/desktop-card-${tag}.html"}`,
    );
    await composer.press("Enter");
    const richReply = log.locator("article", { hasText: `Fake reply: ${rich}` });
    await expect(richReply).toBeVisible({ timeout: 60_000 });
    await expect(richReply.locator("[data-math] math")).toBeVisible({ timeout: 30_000 });
    await expect(richReply.locator('[data-diagram="drawn"] img')).toBeVisible({ timeout: 30_000 });
    const card = richReply.locator(`[data-preview="desktop-card-${tag}.html"] iframe`);
    await expect(card).toBeVisible({ timeout: 30_000 });
    await card.contentFrame().getByRole("button", { name: "Ping" }).click();
    await expect(log).toContainText(`Fake reply: card ping ${tag}`, { timeout: 60_000 });
    await expect(log).not.toHaveAttribute("aria-busy", "true", { timeout: 60_000 });

    // Two chats side by side.
    await resize(shell, page, 1440);
    await page.locator("#chat-menu").click();
    await page.locator('[data-item="beside"]').click();
    await page.locator(`[data-beside="${fixtures.ada}"]`).click();
    await expect(page).toHaveURL((url) => url.searchParams.get("with") === fixtures.ada);
    await expect(page.locator("#composer-beside")).toBeVisible({ timeout: 60_000 });
    await page.locator("[data-close-beside]").click();
    await expect(page.locator("#composer-beside")).toHaveCount(0);
    await resize(shell, page, 1280);

    // The routine calendar, day, week and month.
    await page.goto(new URL("/routines", stack.web).href);
    const pick = (value: string) =>
      page.locator(`main label:has(> input[type="radio"][value="${value}"])`).click();
    await pick("calendar");
    await expect(page).toHaveURL(/view=calendar/);
    await page.getByRole("button", { name: /^Next week$/ }).click();
    await expect(
      page.locator(`main [data-calendar-day] a[href="/bots/${bot}/routines/${made.id}"]`).first(),
    ).toBeVisible({ timeout: 60_000 });
    await pick("month");
    await expect(page).toHaveURL(/span=month/);
    await expect(page.locator("main button[data-day]").nth(27)).toBeVisible();
    await pick("day");
    await expect(page).toHaveURL(/span=day/);
  } finally {
    await rpc(stack, "routines/remove", { botId: bot, routineId: made.id }, cookies).catch(
      () => undefined,
    );
    rmSync(join(folder, `desktop-card-${tag}.html`), { force: true });
  }
});

test("a second company opens in a window and session of its own, and the tray, menus and notes carry both", async ({
  stack,
}, info) => {
  // A stand-in for another company's Novogent on the stack's host and another port: a session
  // shared with the first company would send it that company's sign-in cookie.
  const cookies: string[] = [];
  const secondBotId = "b~00000000000000000000000000000001";
  const standIn = createHttpServer((request, response) => {
    cookies.push(request.headers.cookie ?? "");
    if (serveCompanyManifest(request, response)) return;
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>North</title></head>
<body><main><h1>Second company</h1></main><script>
const desktop = window.novogentDesktop;
desktop?.setAttention({ waiting: [{ id: "${secondBotId}", name: "Ada", line: "Wants your OK" }], unread: [], quickChat: { id: "${secondBotId}", name: "Ada" } });
desktop?.onOpen((request) => { document.body.dataset.opened = request.path; });
desktop?.onCompanies((list) => { document.body.dataset.companies = JSON.stringify(list); });
desktop?.setCompanyLook({ name: "North Coffee", hue: 40, colour: "#0ea5e9", logo: ${JSON.stringify(LOGO)} });
// An SVG is no logo the server would take, so the shell keeps the PNG.
desktop?.setCompanyLook({ name: "North Coffee", hue: 40, colour: "#0ea5e9", logo: "data:image/svg+xml;base64,PHN2Zy8+" });
</script></body></html>`);
  });
  await new Promise<void>((done) => standIn.listen(0, done));
  const address = standIn.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  const first = new URL(stack.web).origin;
  const firstHost = new URL(stack.web).host;
  const second = `http://localhost:${address.port}`;
  // The second company has a name of its own. Beside another company the shell's own menus, tray
  // and notes add its host, since a page picks its name freely.
  const secondName = "North Coffee";
  const secondLabel = `${secondName} (${new URL(second).host})`;
  const data = userDataDir();
  cpSync(shellData, data, { recursive: true });
  const windowsOf = (app: ElectronApplication) =>
    app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((window) => ({
        url: window.webContents.getURL(),
        visible: window.isVisible(),
      })),
    );
  const shown = async (app: ElectronApplication) =>
    (await windowsOf(app))
      .map(({ url, visible }) => {
        const who = url.startsWith(`${first}/`)
          ? "first"
          : url.startsWith(`${second}/`)
            ? "second"
            : url;
        return `${who} ${visible ? "shown" : "hidden"}`;
      })
      .sort();

  try {
    shell = await launch(data, "en");
    const app = shell;
    const page = await app.firstWindow();
    await expect(page.locator(`a[href="/bots/${fixtures.ada}"]`).first()).toBeVisible({
      timeout: 60_000,
    });

    // Add workspace… opens the address page in a window of its own. The company already in the app
    // brings its own window forward instead of a second one.
    let adding = app.waitForEvent("window");
    await clickMenu(app, { id: "add-company" });
    let add = await adding;
    await add.waitForURL("novogent-shell://setup/**");
    await expect(add.getByRole("heading", { level: 1 })).toHaveText("Add a workspace");
    await expect(add.locator("#back")).toHaveAccessibleName(`Back to ${firstHost}`);
    await shoot(app, add, info, "address-add", "en");
    await add.locator("#address").fill(stack.web);
    await add.keyboard.down("Enter");
    await expect.poll(() => add.isClosed(), { timeout: 30_000 }).toBe(true);
    expect(storedCompanies(data).companies).toHaveLength(1);

    adding = app.waitForEvent("window");
    await clickMenu(app, { id: "add-company" });
    add = await adding;
    await add.waitForURL("novogent-shell://setup/**");
    await add.locator("#address").fill(second);
    await add.locator("#address").press("Enter");
    await add.waitForURL(`${second}/`, { timeout: 30_000 });
    await expect(add.getByRole("heading", { level: 1 })).toHaveText("Second company");
    expect(
      await add.evaluate(() => typeof window.novogentDesktop?.setAttention),
      "the second company's page gets the bridge",
    ).toBe("function");
    expect(
      cookies.filter((cookie) => cookie.includes("better-auth")),
      "no request to the second company carried the first one's sign-in",
    ).toEqual([]);
    const added = storedCompanies(data);
    expect(added).toEqual({
      companies: [
        { id: expect.any(String), server: first },
        { id: expect.any(String), server: second },
      ],
      front: second,
    });
    const secondId = added.companies[1]?.id ?? "";
    expect(
      readdirSync(join(data, "Partitions")),
      "each company keeps its own session on disk",
    ).toEqual(expect.arrayContaining([`company-${added.companies[0]?.id}`, `company-${secondId}`]));

    // The tray counts both companies, each company's Bots under its name, with an Open for each.
    if (session.recording) {
      await expect
        .poll(() => trayState().labels, { timeout: 30_000 })
        .toEqual(
          expect.arrayContaining([
            secondLabel,
            "Ada: Wants your OK",
            `Open ${firstHost}`,
            `Open ${secondLabel}`,
            "Chat with Ada",
          ]),
        );
      await info.attach("tray with two companies", {
        body: JSON.stringify(trayState(), null, 2),
        contentType: "application/json",
      });
    } else if (process.platform === "darwin") {
      const panel = await openTrayPanel(app);
      const row = panel.getByRole("button", { name: "Ada Wants your OK" });
      await expect(row).toBeVisible();
      await expect(panel.getByRole("button", { name: /^North Coffee localhost:/ })).toBeVisible();
      for (const colorScheme of ["light", "dark"] as const) {
        await panel.emulateMedia({ colorScheme });
        const found = await scanInPage(panel);
        expect(found, describeViolations(found)).toEqual([]);
      }
      await row.click();
      await expect(add.locator("body")).toHaveAttribute("data-opened", `/bots/${secondBotId}`);
      await expect.poll(() => trayPanelShown(app)).toBe(false);
      // Its page rests hidden for a while; the lists of windows below are the workspaces'.
      await (await app.browserWindow(panel)).evaluate((window) => window.destroy());
    } else {
      unreached(info, "tray-two-companies", "nothing reads the Windows tray's menu");
    }

    // The Window menu switches companies; the one picked comes in front of the menus.
    await expect
      .poll(() =>
        app.evaluate(({ Menu }) =>
          (Menu.getApplicationMenu()?.items ?? [])
            .flatMap((item) => item.submenu?.items ?? [])
            .filter((item) => typeof item.id === "string" && item.id.startsWith("company:"))
            .map((item) => `${item.label} ${item.accelerator ?? ""}`),
        ),
      )
      .toEqual([`${firstHost} CmdOrCtrl+1`, `${secondLabel} CmdOrCtrl+2`]);
    await clickMenu(app, { company: firstHost });
    await expect.poll(() => storedCompanies(data).front).toBe(first);

    // A note from the company not in front names it.
    await app.evaluate(({ BrowserWindow }, origin) => {
      for (const window of BrowserWindow.getAllWindows())
        if (window.webContents.getURL().startsWith(`${origin}/`)) window.hide();
    }, second);
    await add.evaluate(
      (botId) => window.novogentDesktop?.notify({ botId, title: "Ada", body: "Report ready" }),
      secondBotId,
    );
    if (session.recording) {
      await expect
        .poll(() => session.notes().find((note) => note.body === "Report ready"))
        .toEqual({ summary: `Ada · ${secondLabel}`, body: "Report ready" });
    } else {
      unreached(info, "note-two-companies", "notes are recorded on Linux only");
    }

    // Every company page hears the companies, its own marked, with what waits in each.
    await expect
      .poll(async () =>
        JSON.parse((await add.locator("body").getAttribute("data-companies")) ?? "[]"),
      )
      .toEqual([
        {
          id: added.companies[0]?.id,
          label: firstHost,
          hue: expect.any(Number),
          colour: null,
          logo: null,
          waiting: expect.any(Number),
          current: false,
        },
        {
          id: secondId,
          label: secondName,
          hue: 40,
          colour: "#0ea5e9",
          logo: LOGO,
          waiting: 1,
          current: true,
        },
      ]);

    // The first company's switcher names it and counts what waits in the other; picking the other
    // shows it in the first one's place.
    const switcher = page.locator('[data-menu="company-switcher"]');
    await expect(switcher).toHaveAccessibleName(
      new RegExp(
        `^Workspace: ${firstHost} \\d+ Bots?(?: · \\d+ people)?\\. 1 Bot needs you in another workspace\\b`,
      ),
    );
    const [row, chats] = await Promise.all([
      switcher.boundingBox(),
      page.locator('[data-rail-link="chats"]').boundingBox(),
    ]);
    expect(
      row &&
        chats &&
        row.y >= 52 &&
        row.y + row.height < chats.y &&
        Math.abs(row.width - chats.width) < 1,
      "the switcher is the rail's company row, under the title bar and over Chats",
    ).toBe(true);
    await expect(switcher.locator("xpath=ancestor::nav[@data-rail]")).toHaveCount(1);
    await expect(switcher, "the row names the company").toContainText(firstHost);
    await switcher.click();
    const choice = (host: string) =>
      page.locator(`[data-account-card] button[data-company="${host}"]`);
    await expect(choice(firstHost)).toHaveAttribute("aria-current", "true");
    await expect(choice(secondName)).toHaveAccessibleName(`${secondName} 1 Bot needs you`);
    await expect(
      choice(secondName).locator("img[data-company-logo]"),
      "the other company's logo is its tile",
    ).toHaveAttribute("src", LOGO);
    await expect(choice(firstHost).locator("img[data-company-logo]")).toHaveCount(0);
    await choice(secondName).click();
    await expect.poll(() => shown(app)).toEqual(["first hidden", "second shown"]);
    await expect.poll(() => storedCompanies(data).front).toBe(second);
    const sizes = await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows().map((window) => window.getSize().join("x")),
    );
    expect(new Set(sizes).size, "the second company took the first one's size").toBe(1);

    // The Window menu brings a window forward instead; Add workspace… in the switcher opens the
    // address page.
    await clickMenu(app, { company: firstHost });
    await expect.poll(() => shown(app)).toEqual(["first shown", "second shown"]);
    await expect.poll(() => storedCompanies(data).front).toBe(first);

    // What the app keeps, which the Window menu lists, follows an order changed in the panel.
    const order = () => storedCompanies(data).companies.map((company) => company.server);
    await switcher.click();
    await page.locator('[data-account-card] [data-action="arrange-workspaces"]').click();
    const moved = page
      .locator("[data-account-card] li")
      .filter({ has: page.locator(`button[data-company="${secondName}"]`) });
    await moved.locator('[data-action="workspace-up"]').click();
    await expect.poll(order).toEqual([second, first]);
    await moved.locator('[data-action="workspace-down"]').click();
    await expect.poll(order).toEqual([first, second]);
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-account-card]")).toHaveCount(0);

    adding = app.waitForEvent("window");
    await switcher.click();
    await page.locator('[data-account-card] [data-action="add-company"]').click();
    const another = await adding;
    await another.waitForURL("novogent-shell://setup/**");
    await expect(another.getByRole("heading", { level: 1 })).toHaveText("Add a workspace");
    await another.keyboard.down("Escape");
    await expect.poll(() => another.isClosed(), { timeout: 30_000 }).toBe(true);

    // "Open in a new window" shows the other company in a window of its own beside this one instead
    // of in its place. Where it sits is the compositor's on Wayland, so the place is not checked.
    await app.evaluate(({ BrowserWindow }, origin) => {
      BrowserWindow.getAllWindows()
        .find((window) => window.webContents.getURL().startsWith(`${origin}/`))
        ?.close();
    }, second);
    await expect.poll(() => shown(app)).toEqual(["first shown", "second hidden"]);
    await switcher.click();
    const beside = page.locator(`[data-account-card] [data-company-window="${secondName}"]`);
    await expect(beside).toHaveAccessibleName(`Open ${secondName} in a new window`);
    await beside.click();
    await expect
      .poll(() => shown(app), { message: "both companies show, each in its own window" })
      .toEqual(["first shown", "second shown"]);
    // Hidden again, so its late focus cannot put it in front for the checks below.
    await app.evaluate(({ BrowserWindow }, origin) => {
      BrowserWindow.getAllWindows()
        .find((window) => window.webContents.getURL().startsWith(`${origin}/`))
        ?.close();
    }, second);
    await clickMenu(app, { company: firstHost });
    await expect.poll(() => shown(app)).toEqual(["first shown", "second hidden"]);
    await expect.poll(() => storedCompanies(data).front).toBe(first);

    // The main frames stay black in both themes. A theme report from the second
    // company must leave the first page on System and the first menu in English.
    const english =
      process.platform === "darwin"
        ? ["Novogent Dev", "File", "Edit", "View", "Go", "Window"]
        : ["File", "Edit", "View", "Go", "Window", "Help"];
    const turkish =
      process.platform === "darwin"
        ? ["Novogent Dev", "Dosya", "Düzen", "Görünüm", "Git", "Pencere"]
        : ["Dosya", "Düzen", "Görünüm", "Git", "Pencere", "Yardım"];
    const systemDark = () =>
      page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
    const darkFirst = await systemDark();
    const systemTheme = await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource);
    await add.evaluate((dark) => {
      window.novogentDesktop?.setTheme(dark ? "light" : "dark");
      window.novogentDesktop?.setLanguage("tr");
    }, darkFirst);
    const grounds = () =>
      app.evaluate(
        ({ BrowserWindow, nativeTheme }, origins) => ({
          source: nativeTheme.themeSource,
          colours: BrowserWindow.getAllWindows()
            .filter((window) =>
              origins.some((origin) => window.webContents.getURL().startsWith(`${origin}/`)),
            )
            .map((window) => window.getBackgroundColor()),
        }),
        [first, second],
      );
    await expect
      .poll(async () => (await grounds()).colours, {
        message: "both company windows keep the frame's black ground",
      })
      .toEqual([FRAME, FRAME]);
    await expect(page.locator("html")).toHaveClass(
      new RegExp(`(^|\\s)${darkFirst ? "dark" : "light"}(\\s|$)`),
    );
    expect((await grounds()).source, "the app leaves the system's theme alone").toBe(systemTheme);
    expect(await systemDark(), "a company on System still follows the system").toBe(darkFirst);
    expect(await menuLabels(app), "the menus keep the company in front's language").toEqual(
      english,
    );
    await clickMenu(app, { company: secondLabel });
    await expect
      .poll(() => menuLabels(app), { message: "the second company in front brings its language" })
      .toEqual(turkish);
    await clickMenu(app, { company: firstHost });
    await expect.poll(() => menuLabels(app)).toEqual(english);

    // After a restart the company in front shows and the other loads hidden, still counted.
    await app.close();
    shell = await launch(data, "en");
    const again = shell;
    await expect
      .poll(() => shown(again), { timeout: 60_000 })
      .toEqual(["first shown", "second hidden"]);
    if (session.recording)
      await expect
        .poll(() => trayState().labels, { timeout: 30_000 })
        .toEqual(expect.arrayContaining([secondLabel, "Ada: Wants your OK"]));

    // Remove takes the company in front out of the app: its window closes, its session is cleared
    // and its files are gone at the next start.
    await clickMenu(again, { company: secondLabel });
    await expect.poll(() => shown(again)).toEqual(["first shown", "second shown"]);
    expect(
      await again.evaluate(
        ({ Menu }) => Menu.getApplicationMenu()?.getMenuItemById("remove-company")?.label,
      ),
    ).toBe(`Remove ${secondLabel} from the app`);
    await clickMenu(again, { id: "remove-company" });
    await expect.poll(() => shown(again)).toEqual(["first shown"]);
    expect(storedCompanies(data)).toEqual({
      companies: [{ id: expect.any(String), server: first }],
      front: first,
    });
    await again.close();
    shell = await launch(data, "en");
    await shell.firstWindow();
    expect(readdirSync(join(data, "Partitions"))).not.toContain(`company-${secondId}`);
  } finally {
    standIn.close();
  }
});

// oxlint-disable-next-line no-empty-pattern -- Playwright reads fixture dependencies from this pattern.
test("the address page in Turkish, and an unanswered Novogent", async ({}, info) => {
  // On macOS Electron reads the user's preferred languages independently of LANG.
  const data =
    process.platform === "darwin" ? userDataDir({ companies: [], language: "tr" }) : userDataDir();
  shell = await launch(data, "tr");
  const page = await shell.firstWindow();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hangi Novogent?");
  await expect(page.locator("html")).toHaveAttribute("lang", "tr");
  expect(await menuLabels(shell)).toEqual(
    process.platform === "darwin"
      ? ["Novogent Dev", "Dosya", "Düzen", "Görünüm", "Git", "Pencere"]
      : ["Dosya", "Düzen", "Görünüm", "Git", "Pencere", "Yardım"],
  );
  await shoot(shell, page, info, "address-first", "tr");
  await shell.close();

  for (const language of ["en", "tr"] as const) {
    const offlineServer = `http://127.0.0.1:${await closedPort()}`;
    shell = await launch(
      userDataDir({ companies: [{ id: randomUUID(), server: offlineServer }], language }),
      language,
    );
    const offline = await shell.firstWindow();
    await notAnswering(offline);
    await expect(offline.getByRole("heading", { level: 1 })).toHaveText(
      language === "en" ? "Novogent does not answer" : "Novogent cevap vermiyor",
    );
    await expect(offline.locator("#retry")).toBeFocused();
    await shoot(shell, offline, info, "address-offline", language);
    await offline.locator("#another").click();
    await expect(offline.locator("#address")).toBeFocused();
    await expect(offline.locator("#back"), "the way back to the chosen address").toBeVisible();
    if (language === "tr") {
      const adding = shell.waitForEvent("window");
      await clickMenu(shell, { id: "add-company" });
      const add = await adding;
      await add.waitForURL("novogent-shell://setup/**");
      await expect(add.getByRole("heading", { level: 1 })).toHaveText("Çalışma alanı ekle");
      await expect(add.locator("#back")).toHaveAccessibleName(
        `${new URL(offlineServer).host} adresine dön`,
      );
      await expect(
        add.locator("#workspaces-list button"),
        "the app's workspaces are offered beside the new address",
      ).toHaveCount(1);
      await shoot(shell, add, info, "address-add", "tr");
    }
    await shell.close();
  }
  shell = null;
});

// oxlint-disable-next-line no-empty-pattern -- Playwright reads fixture dependencies from this pattern.
test("adding a workspace offers a new one on this computer once the app has its Novogent", async ({}, info) => {
  const standIn = createHttpServer((request, response) => {
    if (serveCompanyManifest(request, response)) return;
    response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    response.end("<!doctype html><title>Local</title><h1>Local</h1>");
  });
  await new Promise<void>((done) => standIn.listen(0, done));
  const address = standIn.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  const server = `http://localhost:${address.port}`;
  const home = userDataDir();
  mkdirSync(join(home, "current"));
  const now = new Date().toISOString();
  writeFileSync(
    join(home, "install.json"),
    JSON.stringify({
      schema: 1,
      version: "0.0.1",
      language: "tr",
      port: address.port,
      workspace: join(home, "workspace"),
      hermes: {
        mode: "separate",
        bin: "hermes",
        agentDir: home,
        home: join(home, "hermes"),
        lockDir: null,
        version: null,
      },
      node: { source: "system", folder: dirname(process.execPath), version: process.version },
      access: { kind: "local" },
      service: "none",
      gatewayService: false,
      installedAt: now,
      updatedAt: now,
    }),
  );
  const addPage = async (app: ElectronApplication) => {
    const adding = app.waitForEvent("window");
    await clickMenu(app, { id: "add-company" });
    const add = await adding;
    await add.waitForURL("novogent-shell://setup/**");
    return add;
  };
  try {
    const other = { id: randomUUID(), server: `http://127.0.0.1:${address.port}` };
    shell = await launch(userDataDir({ companies: [other], language: "tr" }), "tr", [], home);
    await shell.firstWindow();
    let add = await addPage(shell);
    await expect(add.locator("#here-button")).toHaveText("Bu bilgisayardaki Novogent’i aç");
    await shell.close();

    const local = { id: randomUUID(), server, local: true };
    shell = await launch(userDataDir({ companies: [local], language: "tr" }), "tr", [], home);
    const page = await shell.firstWindow();
    await page.waitForURL(`${server}/`);
    add = await addPage(shell);
    await expect(add.locator("#here-button")).toHaveText("Çalışma alanı oluştur");
    await shoot(shell, add, info, "address-add-create", "tr");
    await add.locator("#here-button").click();
    await page.waitForURL(`${server}/welcome/workspace`);
    await expect.poll(() => add.isClosed()).toBe(true);
    await shell.close();
  } finally {
    shell = null;
    standIn.close();
  }
});

test("a company whose tunnel answers an error while its server starts opens by itself once it answers", async () => {
  // A stand-in for a tunnel or proxy: an empty 502 while the server behind it is down, then a
  // Novogent, as under `pnpm dev` when the window opens before the web app's server is up.
  let up = false;
  const tunnel = createHttpServer((request, response) => {
    if (!up) {
      response.writeHead(502).end();
      return;
    }
    if (serveCompanyManifest(request, response)) return;
    response.writeHead(200, { "content-type": "text/html" });
    response.end('<!doctype html><title>Novogent</title><p id="up">up</p>');
  });
  await new Promise<void>((done) => tunnel.listen(0, "127.0.0.1", done));
  try {
    const address = tunnel.address();
    if (address === null || typeof address === "string") throw new Error("No port");
    const server = `http://127.0.0.1:${address.port}`;
    shell = await launch(
      userDataDir({ companies: [{ id: randomUUID(), server }], language: "en" }),
      "en",
    );
    const page = await shell.firstWindow();
    await notAnswering(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Novogent does not answer");
    up = true;
    await page.waitForURL(`${server}/`, { timeout: 30_000 });
    await expect(page.locator("#up")).toHaveText("up");
  } finally {
    tunnel.close();
  }
});

test("a company whose page loads from its service worker while its server is down shows as not answering", async () => {
  // The web app's worker answers a navigation from its cache, so the load itself never fails.
  const worker = `self.addEventListener("install", (event) => {
  event.waitUntil(caches.open("shell").then((cache) => cache.add("/")).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate") event.respondWith(caches.match("/"));
});`;
  const company = createHttpServer((request, response) => {
    if (serveCompanyManifest(request, response)) return;
    if (request.url === "/sw.js") {
      response.writeHead(200, { "content-type": "text/javascript" });
      response.end(worker);
      return;
    }
    response.writeHead(200, { "content-type": "text/html" });
    response.end(`<!doctype html><title>Novogent</title><p id="up">up</p><script>
navigator.serviceWorker.register("/sw.js");
navigator.serviceWorker.ready.then(() => { document.body.dataset.kept = "true"; });
</script>`);
  });
  await new Promise<void>((done) => company.listen(0, "127.0.0.1", done));
  const address = company.address();
  if (address === null || typeof address === "string") throw new Error("No port");
  const server = `http://127.0.0.1:${address.port}`;
  const data = userDataDir({ companies: [{ id: randomUUID(), server }], language: "en" });
  try {
    shell = await launch(data, "en");
    const up = await shell.firstWindow();
    await expect(up.locator("body")).toHaveAttribute("data-kept", "true", { timeout: 30_000 });
    await shell.close();
  } finally {
    company.closeAllConnections();
    await new Promise<void>((done) => company.close(() => done()));
  }
  shell = await launch(data, "en");
  const page = await shell.firstWindow();
  await notAnswering(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Novogent does not answer");
});
