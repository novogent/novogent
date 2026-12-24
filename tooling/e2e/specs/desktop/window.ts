import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:net";
import { homedir, tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import type { ElectronApplication, Page, TestInfo } from "@playwright/test";

import {
  type AccessibilityViolation,
  describeViolations,
  scanAtRest,
  violationsOf,
  wcagTags,
} from "../../src/accessibility.ts";
import { STAMP_KEYWORD, evidenceRun } from "../../src/capture.ts";
import { cacheDir } from "../../src/paths.ts";
import { evidenceStamp, stampPng } from "../../src/stamp.ts";
import { expect, test as base } from "../../src/test.ts";
import { desktopLauncher, prepareDesktop, signInDesktop } from "./launcher.ts";
import type { DesktopSession } from "./session.ts";

// What the desktop specs share: the app started for a test, signed in where the test asks for it,
// and the parts of its windows, menus and tray the specs look at.

export const ONE_PIXEL_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
/** A company's logo as its page reports it to the shell. */
export const LOGO = `data:image/png;base64,${ONE_PIXEL_PNG}`;
/** `--ng-frame`, the ground of a workspace's window and of the buttons on it. */
export const FRAME = "#111114";
export const widths = [1280, 768, 390] as const;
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

/** Folders the run made, taken away when its worker ends. */
export const scratch: string[] = [];

/**
 * An XDG config folder of its own: links to this computer's own entries, so GTK, fonts and
 * settings read as they do for the person, beside an autostart folder of its own, where a Linux
 * run writes its entry. Elsewhere the system keeps login items itself; the specs leave them alone.
 */
function makeConfigHome(): string {
  const configHome = mkdtempSync(join(tmpdir(), "novogent-desktop-e2e-config-"));
  scratch.push(configHome);
  const own = process.env.XDG_CONFIG_HOME || join(homedir(), ".config");
  if (existsSync(own))
    for (const name of readdirSync(own))
      if (name !== "autostart") symlinkSync(join(own, name), join(configHome, name));
  return configHome;
}

interface WorkerFixtures {
  /** Where the app runs and what is recorded of it; the app is built once for the worker. */
  desktop: DesktopSession;
  /** A data folder of the app with the owner signed in to the stack's company. */
  shellData: string;
}

interface TestFixtures {
  configHome: string;
  /** Starts the app; whatever a test started is closed when it ends. */
  launch: ReturnType<typeof desktopLauncher>;
}

/** The `test` of the desktop specs. Each file runs alone: what it needs signed in, it asks for. */
export const test = base.extend<TestFixtures, WorkerFixtures>({
  desktop: [
    // oxlint-disable-next-line no-empty-pattern -- Playwright reads fixture dependencies from this pattern.
    async ({}, use) => {
      const session = await prepareDesktop();
      await use(session);
      await session.stop();
      for (const directory of scratch.splice(0))
        rmSync(directory, { recursive: true, force: true });
    },
    { scope: "worker", timeout: 300_000 },
  ],
  shellData: [
    async ({ desktop, stack, owner }, use) => {
      const server = new URL(stack.web).origin;
      const data = userDataDir({ companies: [{ id: randomUUID(), server }], language: "en" });
      const app = await desktopLauncher(desktop, makeConfigHome())(data, "en");
      try {
        const page = await app.firstWindow();
        await signInDesktop(app, page, stack, (await owner.session()).cookies);
        await expect(page.locator("a[data-roster-link]").first()).toBeVisible({ timeout: 60_000 });
      } finally {
        await app.close();
      }
      await use(data);
    },
    { scope: "worker", timeout: 300_000 },
  ],
  // oxlint-disable-next-line no-empty-pattern -- Playwright reads fixture dependencies from this pattern.
  configHome: async ({}, use) => {
    await use(makeConfigHome());
  },
  launch: async ({ desktop, configHome }, use) => {
    const start = desktopLauncher(desktop, configHome);
    const started: ElectronApplication[] = [];
    await use(async (...options) => {
      const app = await start(...options);
      started.push(app);
      return app;
    });
    for (const app of started) await app.close().catch(() => undefined);
  },
});

export function userDataDir(settings?: object): string {
  const directory = mkdtempSync(join(tmpdir(), "novogent-desktop-e2e-"));
  scratch.push(directory);
  if (settings) writeFileSync(join(directory, "desktop.json"), JSON.stringify(settings));
  return directory;
}

export const trayPanelShown = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().some(
      (window) =>
        window.webContents.getURL().startsWith("novogent-shell://tray") && window.isVisible(),
    ),
  );

/** Opens the menu bar's panel on a Mac by the event a click on the icon sends (launcher.ts). */
export async function openTrayPanel(app: ElectronApplication): Promise<Page> {
  await app.evaluate(() => {
    (globalThis as { novogentTray?: Electron.Tray }).novogentTray?.emit("click");
  });
  await expect.poll(() => trayPanelShown(app)).toBe(true);
  const panel = app.windows().find((page) => page.url().startsWith("novogent-shell://tray"));
  if (!panel) throw new Error("The panel has no page");
  return panel;
}

/** Exercise the shell's close and reopen path. Closing the last window quits Linux. */
export async function hideCompany(app: ElectronApplication, page: Page) {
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

export const setTheme = (app: ElectronApplication, theme: Theme) =>
  app.evaluate(({ nativeTheme }, next) => {
    nativeTheme.themeSource = next;
  }, theme);

/**
 * The title bar the page draws under the window's own buttons: the overlay's height, who draws
 * the row (`data-titlebar`), whether it moves the window, whether every row of it reaches the
 * buttons' bottom, so nothing under it slides beneath them, and whether its controls stay clear
 * of the buttons and keep their clicks.
 */
export const titleBar = (page: Page) =>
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
export const islandTop = (page: Page) =>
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

/**
 * The labels of the first row's controls whose clicks the window takes to move itself. The system
 * reads the drag and no-drag boxes in document order, the last one over a point winning whatever is
 * drawn on top, and a click Playwright sends never meets them, so only this sees a dead button.
 */
export const deadControls = (page: Page) =>
  page.evaluate(() => {
    const regions = [...document.querySelectorAll("body *")].flatMap((element) => {
      const region = getComputedStyle(element).getPropertyValue("-webkit-app-region");
      return region === "drag" || region === "no-drag"
        ? [{ region, box: element.getBoundingClientRect() }]
        : [];
    });
    return [...document.querySelectorAll("[data-frame-nav] :is(a, button), [data-window-menu]")]
      .filter((control) => {
        const box = control.getBoundingClientRect();
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        const last = regions.findLast(
          ({ box: over }) => x >= over.left && x < over.right && y >= over.top && y < over.bottom,
        );
        return box.width > 0 && last?.region === "drag";
      })
      .map((control) => control.getAttribute("aria-label"));
  });

export const menuLabels = (app: ElectronApplication) =>
  app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.map((item) => item.label) ?? []);

export async function resize(app: ElectronApplication, page: Page, width: number): Promise<void> {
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
export async function shoot(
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
        spec: `desktop/${basename(info.file, ".spec.ts")}`,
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
export async function scanInPage(page: Page): Promise<AccessibilityViolation[]> {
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
export const notAnswering = (page: Page) =>
  expect(page).toHaveURL(/^novogent-shell:\/\/setup\//, { timeout: 30_000 });

export async function closedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  await new Promise<void>((done) => server.close(() => done()));
  if (address === null || typeof address === "string") throw new Error("No port");
  return address.port;
}

/** The tray item the app registered, read over D-Bus the way a desktop's tray host reads it. */
export function trayState(session: DesktopSession): { tooltip: string; labels: string[] } {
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
export function storedCompanies(directory: string): {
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
export const clickMenu = (app: ElectronApplication, target: { id: string } | { company: string }) =>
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
export async function leave(
  page: Page,
  what: Leaving,
  { press }: { press: boolean },
): Promise<boolean> {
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

export async function openWorkspace(page: Page) {
  // The list stays open once pressed, so a second press would fold it.
  const more = page.locator('[data-rail] [data-menu="rail-more"]');
  await expect(more).toBeVisible({ timeout: 60_000 });
  if ((await more.getAttribute("aria-expanded")) !== "true") await more.click();
  await page.locator('[data-rail-more="/company"]').click();
}
