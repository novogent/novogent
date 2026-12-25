import {
  BrowserWindow,
  desktopCapturer,
  dialog,
  globalShortcut,
  ipcMain,
  screen,
  shell,
  systemPreferences,
  type Display,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type NativeImage,
  type Size,
} from "electron";
import { z } from "zod";

import type { ScreenAnswer } from "../../shared/channels.ts";
import { SCREEN_CHANNELS, type ScreenPicture, type ScreenWindow } from "../../shared/screen.ts";
import { ShellPage } from "../shell-page.ts";
import type { Strings } from "../strings.ts";
import { CANCELLED, ScreenStep } from "./step.ts";

const isMac = process.platform === "darwin";
/** There a program sees only what the person picks in the system's own chooser. */
const isWayland = process.platform === "linux" && process.env.XDG_SESSION_TYPE === "wayland";

/** How long the system takes to draw what stood behind a window that went away. */
const SETTLE_MS = 250;
const FULL_SCREEN_MS = 2_000;
const HOLD_MS = 15_000;
/** The person reads and answers the system's chooser in this time. */
const CHOOSER_MS = 5 * 60_000;
const READY_MS = 10_000;
const LIST_SIZE = { width: 320, height: 200 };
/** The largest file a message takes. */
const LARGEST_BYTES = 25 * 1024 * 1024;
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const MAC_SCREEN_SETTINGS =
  "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture";

const pngSchema = z
  .instanceof(Uint8Array)
  .refine((bytes) => bytes.length <= LARGEST_BYTES && PNG.every((byte, at) => bytes[at] === byte));

/** Shows a window without the focus; Wayland knows no such way, and the window must appear. */
const appear = (window: BrowserWindow) => (isWayland ? window.show() : window.showInactive());

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function pictureOf(image: NativeImage): ScreenPicture | null {
  if (image.isEmpty()) return null;
  const { width, height } = image.getSize();
  const pixels = image.toBitmap();
  return pixels.length === width * height * 4 ? { width, height, pixels } : null;
}

const pixelsOf = ({ size, scaleFactor }: Display): Size => ({
  width: Math.round(size.width * scaleFactor),
  height: Math.round(size.height * scaleFactor),
});

/** Room for a whole screen or window at its own size, on whichever screen it stands. */
function largest(): Size {
  const sizes = screen.getAllDisplays().map(pixelsOf);
  return {
    width: Math.max(...sizes.map(({ width }) => width)),
    height: Math.max(...sizes.map(({ height }) => height)),
  };
}

/** The part of a source's id that names the window: "window:42:0" and "window:42:1" are one. */
const windowNumber = (id: string) => id.split(":")[1];

interface Shot {
  display: Display;
  picture: ScreenPicture;
  picked: boolean;
}

/** One screen's window in the step. */
interface Sheet {
  window: BrowserWindow;
  shot: Shot;
  drawn: boolean;
}

interface ScreensOptions {
  /** The folder of the built preload and pages. */
  directory: string;
  strings: () => Strings;
  background: () => string;
  /** Whether the person was told once why a Mac asks for the screen. */
  told: () => boolean;
  tell: () => void;
  /** Closes what stands over everything and is not a window to bring back. */
  closePanel: () => void;
  /** The app locked meanwhile: `keep` has the window come back with the lock instead. */
  locked: () => boolean;
  keep: (window: BrowserWindow) => void;
  quitting: () => boolean;
}

/**
 * "Show the screen": the app's windows step aside, every screen is held as a still picture under a
 * page of the app's own, and only the part the person takes and marks there leaves this class.
 */
export class Screens {
  private readonly options: ScreensOptions;
  private readonly page: ShellPage;
  private readonly step: ScreenStep<Shot>;
  private sheets: Sheet[] = [];
  private end: ((answer: ScreenAnswer) => void) | null = null;

  constructor(options: ScreensOptions) {
    this.options = options;
    this.page = new ShellPage(options.directory, "screen");
    this.step = new ScreenStep<Shot>({
      allowed: () => this.allowed(),
      stepAside: () => this.stepAside(),
      hold: () => (isWayland ? this.holdPicked() : this.holdScreens()),
      ask: (shots, signal) => this.ask(shots, signal),
      within: isWayland ? CHOOSER_MS : HOLD_MS,
      warn: (message) => console.warn(message),
    });
    ipcMain.handle(SCREEN_CHANNELS.state, (event) => {
      const sheet = this.sheetOf(event);
      if (!sheet) return null;
      const { language, screenStrings } = options.strings();
      const { picture, picked } = sheet.shot;
      return { language, strings: screenStrings(), picture, picked };
    });
    ipcMain.on(SCREEN_CHANNELS.ready, (event) => {
      const sheet = this.sheetOf(event);
      if (sheet) this.show(sheet);
    });
    ipcMain.on(SCREEN_CHANNELS.chosen, (event) => {
      const sheet = this.sheetOf(event);
      if (!sheet) return;
      const others = this.sheets.filter((each) => each !== sheet);
      this.sheets = [sheet];
      for (const { window } of others) window.destroy();
    });
    ipcMain.handle(SCREEN_CHANNELS.windows, (event) =>
      this.sheetOf(event) ? this.windows().catch(() => []) : [],
    );
    ipcMain.handle(SCREEN_CHANNELS.window, async (event, raw: unknown) => {
      if (!this.sheetOf(event) || typeof raw !== "string") return null;
      const { end } = this;
      const picture = await this.windowPicture(raw).catch(() => null);
      if (!picture) end?.({ ok: false, problem: "gone" });
      return picture;
    });
    ipcMain.on(SCREEN_CHANNELS.use, (event, raw: unknown) => {
      if (!this.sheetOf(event)) return;
      const png = pngSchema.safeParse(raw);
      this.end?.(png.success ? { ok: true, png: png.data } : { ok: false, problem: "failed" });
    });
    ipcMain.on(SCREEN_CHANNELS.cancel, (event) => {
      if (this.sheetOf(event)) this.end?.(CANCELLED);
    });
  }

  get running(): boolean {
    return this.step.running;
  }

  take(): Promise<ScreenAnswer> {
    return this.step.take();
  }

  cancel(): void {
    this.step.cancel();
  }

  private sheetOf(event: IpcMainEvent | IpcMainInvokeEvent): Sheet | null {
    return this.sheets.find(({ window }) => this.page.sent(event, window)) ?? null;
  }

  /** A Mac asks for the screen once, so the person hears first what for, and later where to allow it. */
  private async allowed(): Promise<boolean> {
    const granted = () => !isMac || systemPreferences.getMediaAccessStatus("screen") === "granted";
    if (granted()) return true;
    const { t } = this.options.strings();
    if (this.options.told()) {
      const { response } = await dialog.showMessageBox({
        type: "info",
        message: t("screen.refusedTitle"),
        detail: t("screen.refusedBody"),
        buttons: [t("screen.openSettings"), t("screen.notNow")],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      });
      if (response === 0) void shell.openExternal(MAC_SCREEN_SETTINGS);
      return false;
    }
    const { response } = await dialog.showMessageBox({
      type: "info",
      message: t("screen.askTitle"),
      detail: t("screen.askBody"),
      buttons: [t("screen.continue"), t("screen.notNow")],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    if (response !== 0) return false;
    this.options.tell();
    // A Mac asks, and lists the app in its settings, only once the app has tried.
    await desktopCapturer
      .getSources({ types: ["screen"], thumbnailSize: { width: 1, height: 1 } })
      .catch(() => []);
    return granted();
  }

  private stepAside() {
    const focused = BrowserWindow.getFocusedWindow();
    const away: { window: BrowserWindow; full: boolean }[] = [];
    this.options.closePanel();
    const go = async () => {
      for (const window of BrowserWindow.getAllWindows()) {
        if (window.isDestroyed() || !window.isVisible() || window.isMinimized()) continue;
        const full = isMac && window.isFullScreen();
        // On a Mac a full-screen window has a space of its own and covers nothing elsewhere.
        if (full && window !== focused) continue;
        away.push({ window, full });
        if (full) {
          const left = new Promise<void>((done) => window.once("leave-full-screen", () => done()));
          window.setFullScreen(false);
          await Promise.race([left, pause(FULL_SCREEN_MS)]);
        }
        if (!window.isDestroyed()) window.hide();
      }
      await pause(SETTLE_MS);
    };
    const back = () => {
      if (this.options.quitting()) return;
      const locked = this.options.locked();
      for (const { window, full } of away) {
        if (window.isDestroyed()) continue;
        if (locked) this.options.keep(window);
        else {
          if (!window.isVisible()) appear(window);
          if (full) window.setFullScreen(true);
        }
      }
      if (!locked && away.some(({ window }) => window === focused) && !focused?.isDestroyed())
        focused?.focus();
    };
    return { done: go(), back };
  }

  private async holdScreens(): Promise<Shot[]> {
    const displays = screen.getAllDisplays();
    const shots: Shot[] = [];
    for (const [at, display] of displays.entries()) {
      const sources = await desktopCapturer.getSources({
        types: ["screen"],
        thumbnailSize: pixelsOf(display),
      });
      // Some systems name no screen; their list then has the same order.
      const unnamed =
        sources.length === displays.length && sources.every((each) => !each.display_id);
      const source = unnamed
        ? sources[at]
        : sources.find(({ display_id }) => display_id === String(display.id));
      const picture = source && pictureOf(source.thumbnail);
      if (picture) shots.push({ display, picture, picked: false });
    }
    if (shots.length === 0) throw new Error("no screen gave a picture");
    return shots;
  }

  private async holdPicked(): Promise<Shot[]> {
    const [source] = await desktopCapturer.getSources({
      types: ["screen", "window"],
      thumbnailSize: largest(),
    });
    const picture = source && pictureOf(source.thumbnail);
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    return picture ? [{ display, picture, picked: true }] : [];
  }

  /** The windows of other programs that stand on a screen now. */
  private async windows(): Promise<ScreenWindow[]> {
    const own = new Set(
      BrowserWindow.getAllWindows().map((window) => windowNumber(window.getMediaSourceId())),
    );
    const sources = await desktopCapturer.getSources({
      types: ["window"],
      thumbnailSize: LIST_SIZE,
    });
    return sources.flatMap(({ id, name, thumbnail }) => {
      const picture = own.has(windowNumber(id)) || !name.trim() ? null : pictureOf(thumbnail);
      return picture ? [{ id, name, picture }] : [];
    });
  }

  /** One window at its full size. A window that closed gives none, and nothing takes its place. */
  private async windowPicture(id: string): Promise<ScreenPicture | null> {
    const sources = await desktopCapturer.getSources({
      types: ["window"],
      thumbnailSize: largest(),
    });
    const source = sources.find((each) => each.id === id);
    return source ? pictureOf(source.thumbnail) : null;
  }

  private ask(shots: Shot[], signal: AbortSignal): Promise<ScreenAnswer> {
    return new Promise((resolve, reject) => {
      const cancel = () => end(CANCELLED);
      const fail = () => end({ ok: false, problem: "failed" });
      const moved = (_event: unknown, _display: Display, changed: string[]) => {
        if (changed.some((each) => each !== "workArea")) cancel();
      };
      const late = setTimeout(() => {
        if (this.sheets.some(({ drawn }) => !drawn)) fail();
      }, READY_MS);
      // The keys reach these windows only with the focus, which a system may refuse. Wayland gives
      // it to the one window there, and would ask the person about a key for every program.
      const escape = !isWayland && globalShortcut.register("Escape", cancel);
      const end = (answer: ScreenAnswer) => {
        if (this.end !== end) return;
        this.end = null;
        clearTimeout(late);
        if (escape) globalShortcut.unregister("Escape");
        signal.removeEventListener("abort", cancel);
        screen.off("display-added", cancel);
        screen.off("display-removed", cancel);
        screen.off("display-metrics-changed", moved);
        const { sheets } = this;
        this.sheets = [];
        for (const { window } of sheets) window.destroy();
        resolve(answer);
      };
      this.end = end;
      signal.addEventListener("abort", cancel);
      screen.on("display-added", cancel);
      screen.on("display-removed", cancel);
      screen.on("display-metrics-changed", moved);
      if (signal.aborted) return cancel();
      try {
        for (const shot of shots) this.sheets.push({ window: this.open(shot), shot, drawn: false });
        for (const sheet of this.sheets) {
          const { window } = sheet;
          const ours = () => this.sheets.includes(sheet);
          window.on("closed", () => ours() && cancel());
          window.webContents.on("render-process-gone", () => ours() && fail());
          window.webContents.on("did-fail-load", () => ours() && fail());
          void window.loadURL(this.page.url).catch(() => undefined);
        }
      } catch (error) {
        // First, because what ends the step also settles this promise.
        reject(error);
        cancel();
      }
    });
  }

  private open({ display }: Shot): BrowserWindow {
    const window = new BrowserWindow({
      ...display.bounds,
      show: false,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      hasShadow: false,
      roundedCorners: false,
      enableLargerThanScreen: true,
      title: this.options.strings().t("screen.show"),
      backgroundColor: this.options.background(),
      // Above the taskbar and the panels, which a Linux desktop gives to a full-screen window only.
      ...(process.platform === "linux" ? { fullscreen: true } : { fullscreenable: false }),
      ...(isMac ? { type: "panel" } : {}),
      webPreferences: this.page.preferences(),
    });
    window.setMenuBarVisibility(false);
    window.setAlwaysOnTop(true, "screen-saver");
    if (isMac) {
      window.excludedFromShownWindowsMenu = true;
      window.setVisibleOnAllWorkspaces(true, {
        visibleOnFullScreen: true,
        skipTransformProcessType: true,
      });
      // Under the menu bar otherwise.
      window.setBounds(display.bounds);
    }
    return window;
  }

  /** The screen the pointer is on takes the keyboard. */
  private show(sheet: Sheet): void {
    sheet.drawn = true;
    appear(sheet.window);
    const here = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    if (sheet.shot.display.id === here.id || this.sheets.length === 1) sheet.window.focus();
  }
}
