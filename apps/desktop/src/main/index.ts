/**
 * Novogent for macOS, Windows and Linux: a window onto each company's Novogent. The shell carries
 * no running server. Each workspace has an address the person can add
 * on the address page and the shell keeps one window per company, each on a session of its own.
 * The pages run sandboxed and isolated; the preload is all they reach. Around them the shell adds
 * what a browser tab cannot: the tray with what waits for the person in every company, the Dock
 * or taskbar badge, native notifications, a global quick-chat shortcut, `novogent://` links and
 * opening when the person signs in to the computer.
 */
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  net,
  Notification,
  powerMonitor,
  protocol,
  screen,
  session,
  shell,
  systemPreferences,
  Tray,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
  type NativeImage,
  type Session,
  type WebContents,
} from "electron";

import type { Language } from "@novogent/i18n";
import {
  createTranslate,
  layoutOf,
  pendingUpdate,
  planOf,
  readInstallation,
  readOwnerCode,
  readWorkspaces,
  workspaceOrigin,
  setupLink,
  waitForServer,
  waitsForOwner,
  type InstallState,
} from "@novogent/installer";
import { trustSystemCertificates } from "@novogent/installer/certificates";

import { autoUpdater, type AppUpdater } from "electron-updater";

import manifest from "../../package.json" with { type: "json" };
import {
  CHANNELS,
  isLockAfter,
  PICTURE_SCHEME,
  type CompanyChoice,
  type CompanyLook,
  type LockState,
  type OpenFileResult,
  type PageRole,
  type RoleAnswer,
  type ScreenAnswer,
  type UpdateStatus,
  type Wake,
} from "../shared/channels.ts";
import { isInstallFlow, type AnswerResult, type InstallFlow } from "../shared/install.ts";
import { Press } from "../shared/press.ts";
import type { ConnectResult, SetupMode, SetupState } from "../shared/setup.ts";
import { Asides, type Aside } from "./asides.ts";
import {
  attentionCount,
  attentionSchema,
  CompanyNotes,
  EMPTY_ATTENTION,
  notePath,
  noteSchema,
  restSchema,
  ringPath,
  ringSchema,
  type Attention,
  type Note,
  type Rest,
  type Ring,
} from "./attention.ts";
import { CaptureGrants, capturesOf } from "./capture.ts";
import {
  companyLabels,
  followLocal,
  insideFolder,
  frontCompany,
  isCompanyLook,
  markLocal,
  pageText,
  partitionOf,
  removeStrayPartitions,
  shellLabel,
  withCapture,
  withCompany,
  withCompanyAt,
  withoutCompany,
  workspaceLink,
} from "./companies.ts";
import { showContextMenus } from "./context-menu.ts";
import {
  appPath,
  botChatPath,
  chatPath,
  linkCompany,
  linkInArguments,
  linkPath,
  parseDeepLink,
  SCHEME,
} from "./deep-link.ts";
import { CompanyFollower } from "./follower.ts";
import { Graphics, PageCrashes } from "./graphics.ts";
import { systemLoginItem, type LoginItem, type LoginItemState } from "./login-item.ts";
import {
  appIcon,
  badgeIcon,
  FRAME_GROUND,
  MENU_BAR_SIZE,
  templateIcon,
  trayIcon,
  windowBackground,
  type Bitmap,
} from "./icon.ts";
import { AppLock } from "./lock.ts";
import { menuTemplate } from "./menu.ts";
import {
  frameNavigation,
  isExternal,
  isShellPage,
  mainNavigation,
  originOf,
  permissionVerdict,
  SETUP_ORIGIN,
  SETUP_SCHEME,
  SETUP_URL,
  signInNavigation,
  windowOpen,
  type Origins,
} from "./navigation.ts";
import { followDevices, type Devices } from "./device/index.ts";
import { appName, localHome, quickChatShortcut, showScreenShortcut } from "./identity.ts";
import { InstallSession, runFlow } from "./installer.ts";
import { NewWindows } from "./new-windows.ts";
import { copiesRoot, openFile, removeOldCopies } from "./open-file.ts";
import { PICTURE_PRIVILEGES, servePictures } from "./pictures.ts";
import { probeServer } from "./probe.ts";
import { hostOf, parseServerAddress } from "@novogent/core/server-address";
import { Screens } from "./screen/index.ts";
import { CANCELLED } from "./screen/step.ts";
import { serveSetupPage, SETUP_PRIVILEGES } from "./setup-page.ts";
import {
  besideBounds,
  onScreen,
  settingsStore,
  type Capture,
  type Company,
  type Follow,
  type SettingsStore,
  type WindowBounds,
} from "./state.ts";
import { spellingLanguages } from "./spelling.ts";
import { createStrings, isLanguage, startLanguage, type Strings } from "./strings.ts";
import { menuPointSchema, titleBarOptions } from "./title-bar.ts";
import {
  trayCount,
  trayPanelState,
  trayTemplate,
  trayTooltip,
  type TrayActions,
  type TrayCompany,
} from "./tray-menu.ts";
import { TrayPanel } from "./tray-panel.ts";
import { TrayPictures } from "./tray-pictures.ts";
import { AppUpdates, updateOffered } from "./updates.ts";

const APP_ID = manifest.build.appId;
const isMac = process.platform === "darwin";
const isWindows = process.platform === "win32";
/** "Novogent", or "Novogent Dev" for a development run beside an installed app (identity.ts). */
const APP_NAME = appName(app.isPackaged);
/** The global shortcut that opens a quick chat with the main Bot, or steps back from it. */
const QUICK_CHAT = quickChatShortcut(app.isPackaged);
/** The global shortcut that takes a picture of the screen for the quick chat. */
const SHOW_SCREEN = showScreenShortcut(app.isPackaged);
const DEFAULT_SIZE = { width: 1200, height: 800 };
/** A chat window stays under the 900 px from which the page draws its wide frame. */
const ASIDE_SIZE = { width: 440, height: 680, minWidth: 360, minHeight: 420, maxWidth: 880 };
/** How often the lock looks at how long the computer has rested. */
const IDLE_CHECK_MS = 15_000;
/**
 * A window hidden this long gives up its page, whose company the main process then follows itself.
 * A development run may name another time.
 */
const REST_AFTER_MS =
  (app.isPackaged ? 0 : Number(app.commandLine.getSwitchValue("novogent-rest-after"))) ||
  10 * 60_000;
/** Chromium's code for a navigation the shell itself cancelled, which is not a failure. */
const ABORTED = -3;

trustSystemCertificates();

// A development run keeps its own name and data, apart from an installed app's, and so its own
// single-instance lock, which Electron keys on the data folder; --user-data-dir wins.
if (!app.isPackaged) {
  app.setName(APP_NAME);
  if (!app.commandLine.hasSwitch("user-data-dir"))
    app.setPath("userData", join(app.getPath("appData"), APP_NAME));
}
const graphics = new Graphics({
  platform: process.platform,
  folder: app.getPath("userData"),
  args: process.argv.slice(1),
  now: Date.now,
  warn: (message) => console.warn(message),
  drawSlowly: () => {
    app.disableHardwareAcceleration();
    app.commandLine.appendSwitch("disable-gpu");
    app.commandLine.appendSwitch("disable-gpu-compositing");
  },
  restart: (args) => {
    // The app that starts must find the lock free, or it takes itself for a second one and ends.
    app.releaseSingleInstanceLock();
    // An AppImage runs from a mount that goes with this process, so the file itself starts again.
    const { APPIMAGE } = process.env;
    app.relaunch({ args, ...(APPIMAGE ? { execPath: APPIMAGE } : {}) });
    app.exit(0);
  },
  later: (ms, act) => {
    const timer = setTimeout(act, ms);
    return () => clearTimeout(timer);
  },
});
// Once, before the app is ready: a later call would replace the schemes an earlier one registered.
protocol.registerSchemesAsPrivileged([
  { scheme: SETUP_SCHEME, privileges: SETUP_PRIVILEGES },
  { scheme: PICTURE_SCHEME, privileges: PICTURE_PRIVILEGES },
]);

let settings: SettingsStore;
let strings: Strings;
let updates: AppUpdates;
/** The update item the menus show, so a download's progress does not rebuild them. */
let menuUpdate: "check" | "install" | null = null;
/** Null where this run cannot open itself at login. */
let loginItem: LoginItem | null = null;
let tray: Tray | null = null;
/** The count the tray's image shows. Linux's tray logs a GTK warning for every new image. */
let trayShows = 0;
let trayWorks = false;
/** What the menu bar icon opens on a Mac; elsewhere the tray has its menu. */
let trayPanel: TrayPanel | null = null;
/** Bots' work on this computer, once the menus stand. */
let devices: Devices | null = null;
let quitting = false;
let ready = false;
let pendingLink: string | null = null;
let setupDirectory = "";
/** Sign-in windows a company's Novogent opened, for their own navigation rule. */
const signInWindows = new WeakSet<WebContents>();
/** The windows that a company's page or a frame in it is about to open for a press. */
const newWindows = new NewWindows();
/**
 * The person's last press in a window, in its page or a frame of it. It pays only for what the page
 * itself asks (recording, a move to another site), never for a frame's new window.
 */
const presses = new WeakMap<WebContents, Press>();

/** A press leads to another site at once; a call or a photo may prepare for a while first. */
const OPEN_WITHIN_MS = 5_000;
const CAPTURE_WITHIN_MS = 30_000;

/** Spends the person's last press in `contents`, if it is recent. */
const takePress = (contents: WebContents, within: number): boolean =>
  presses.get(contents)?.take(Date.now(), within) === true;

/**
 * The real origin of the page `contents` shows. Its address does not tell: a sandboxed document
 * at the company's own address has the origin `"null"`, as an error page has.
 */
function pageOriginOf(contents: WebContents): string {
  try {
    return contents.mainFrame.origin;
  } catch {
    // The frame went away, as when its process crashed.
    return "null";
  }
}

/**
 * A company's window. Its id is the company's and names the window's session partition; a window
 * on the address page for a company not added yet holds an id no company has until it connects.
 */
interface Slot {
  readonly id: string;
  readonly window: BrowserWindow;
  hiddenAt: number | null;
  /** A direct visit to installation settings keeps the stored HTTPS origin for next launch. */
  managementOrigin?: string;
  /** What the address page in this window shows, and the installer flow it runs as it opens. */
  setup: { mode: SetupMode; prefill: string; flow: InstallFlow | null };
  /** What waits for the person in this company, as its page last reported. */
  attention: Attention;
  /** What its page says about closing while the window is hidden; null until it can say. */
  rest: Rest | null;
  /** The window has been in front of the person, who may come back to it soon. */
  shown: boolean;
  /** Its page is about to close, once the company is followed without it. */
  resting: boolean;
  /** Sign-in windows its page opened and the person has not closed. */
  children: number;
  /**
   * The theme the page shows, dark or not, for the ground of a window it opens (a sign-in); null
   * until it reports, and such a window follows the system meanwhile.
   */
  dark: boolean | null;
  /** The page's language, which the menus and the tray take while this company is in front. */
  language: Language | null;
}

const slots = new Map<string, Slot>();

/*
 * What stays of a company while it has no window: its notes, its look, the page it was left on
 * and the follower that stands in for its page.
 */
const followers = new Map<string, CompanyFollower>();
const companyNotes = new Map<string, CompanyNotes>();
/** The note of each company's ringing call, closed once the call stops. */
const rings = new Map<string, { call: string; note: Notification }>();
const looks = new Map<string, CompanyLook>();
const leftAt = new Map<string, string>();

function notesOf(id: string): CompanyNotes {
  let notes = companyNotes.get(id);
  if (!notes) companyNotes.set(id, (notes = new CompanyNotes()));
  return notes;
}

/** What waits in a company: as its page reports it, else as its follower works it out. */
function attentionOf(id: string): Attention {
  const reported = slots.get(id)?.attention;
  return reported && reported !== EMPTY_ATTENTION
    ? reported
    : (followers.get(id)?.attention ?? EMPTY_ATTENTION);
}
/** The installer flow each window's installer page runs or ran last, by the window's id. */
const installs = new Map<string, InstallSession>();

const companies = (): readonly Company[] => settings.read().companies;
const companyOf = (id: string): Company | null =>
  companies().find((company) => company.id === id) ?? null;
const serverOf = (slot: Slot): string | null =>
  slot.managementOrigin ?? companyOf(slot.id)?.server ?? null;
const live = (slot: Slot): boolean => !slot.window.isDestroyed();

/** The company window whose page `contents` is; sign-in windows and anything else are none. */
function slotOf(contents: WebContents | null | undefined): Slot | null {
  if (!contents) return null;
  for (const slot of slots.values()) {
    if (live(slot) && slot.window.webContents === contents) return slot;
  }
  return null;
}

/** A window that shows a company's page, the company's own or a small chat one. */
interface Holder {
  /** The company's id. */
  id: string;
  window: BrowserWindow;
  server: string | null;
  slot: Slot | null;
}

const holderOfAside = (aside: Aside): Holder => ({
  id: aside.company,
  window: aside.window,
  server: companyOf(aside.company)?.server ?? null,
  slot: null,
});

/** The window of a company whose page `contents` is; sign-in windows and anything else are none. */
function holderOf(contents: WebContents | null | undefined): Holder | null {
  const slot = slotOf(contents);
  if (slot) return { id: slot.id, window: slot.window, server: serverOf(slot), slot };
  const aside = asides.of(contents);
  return aside && holderOfAside(aside);
}

const originsOf = (holder: Pick<Holder, "server"> | null): Origins => ({
  server: holder?.server ?? null,
  setup: SETUP_ORIGIN,
});

const inView = ({ window }: Pick<Holder, "window">): boolean =>
  !window.isDestroyed() && window.isVisible() && !window.isMinimized();

/** Whether a company is a Novogent installed on this computer, or a workspace beside it. */
const onThisComputer = (id: string): boolean =>
  companyOf(id)?.local === true || localFiles(id) !== null;

/** Asks the person whether a company's page may record, naming the company by its host. */
async function askCapture(
  _id: string,
  devices: readonly Capture[],
  contents: WebContents,
): Promise<boolean> {
  const holder = holderOf(contents);
  const server = holder?.server;
  if (!holder || !server || !inView(holder)) return false;
  const { t } = strings;
  const [device = "microphone"] = devices;
  const { response } = await dialog.showMessageBox(holder.window, {
    type: "question",
    message: t(`capture.${devices.length > 1 ? "both" : device}`, { host: hostOf(server) }),
    detail: t("capture.detail"),
    buttons: [t("capture.allow"), t("capture.refuse")],
    // A key pressed as the question appears must not be a yes.
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  });
  return response === 0 && holderOf(contents)?.server === server;
}

const captureGrants = new CaptureGrants<WebContents>({
  onThisComputer,
  inView: (contents) => {
    const holder = holderOf(contents);
    return holder !== null && inView(holder);
  },
  allowed: (id) => companyOf(id)?.capture ?? [],
  pressed: (contents) => takePress(contents, CAPTURE_WITHIN_MS),
  ask: askCapture,
  allow: (id, devices) =>
    void settings.update({ companies: withCapture(companies(), id, devices) }),
});

function image(draw: (size: number) => Bitmap, size: number): NativeImage {
  const one = draw(size);
  const two = draw(size * 2);
  const bytes = ({ data }: Bitmap) => Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const result = nativeImage.createFromBitmap(bytes(one), {
    width: one.width,
    height: one.height,
    scaleFactor: 1,
  });
  result.addRepresentation({
    scaleFactor: 2,
    width: two.width,
    height: two.height,
    buffer: bytes(two),
  });
  return result;
}

const windowIcon = () => image(appIcon, 128);

/** Opens a window again whose page process crashed, or has `say` tell the person that it crashed. */
function recoverPage(window: BrowserWindow, say: () => void): void {
  const crashes = new PageCrashes();
  const contents = window.webContents;
  contents.on("render-process-gone", (_event, { reason, exitCode }) => {
    if (quitting || reason === "clean-exit") return;
    console.warn(`Novogent: a page ended (${reason}, ${exitCode}).`);
    const next = crashes.next(Date.now(), originOf(contents.getURL()) === SETUP_ORIGIN);
    // Outside the event, in which Chromium still takes the old process down.
    setImmediate(() => {
      if (window.isDestroyed() || next === "leave") return;
      if (next === "reload") contents.reload();
      else say();
    });
  });
}

function rememberBounds(slot: Slot): void {
  const { window } = slot;
  let timer: NodeJS.Timeout | undefined;
  const save = () => {
    if (window.isDestroyed() || window.isFullScreen() || window.isMinimized()) return;
    if (!companyOf(slot.id)) return;
    const { x, y, width, height } = window.getNormalBounds();
    const place = { x, y, width, height, maximized: window.isMaximized() };
    settings.update({
      companies: companies().map((company) =>
        company.id === slot.id ? { ...company, window: place } : company,
      ),
    });
  };
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  };
  window.on("resize", later);
  window.on("move", later);
  window.on("close", () => {
    clearTimeout(timer);
    save();
  });
}

/** A company's saved place while a corner of it is on a screen; a new window takes the default size. */
function placeFor(id: string): WindowBounds | null {
  const saved = companyOf(id)?.window;
  const areas = screen.getAllDisplays().map((display) => display.workArea);
  return saved && onScreen(saved, areas) ? saved : null;
}

/** A window on company `id`'s own session, not shown yet; every page of a company runs this way. */
function companyWindow(
  id: string,
  options: Electron.BrowserWindowConstructorOptions,
): BrowserWindow {
  const partition = partitionOf(id);
  prepareSession(session.fromPartition(partition), id);
  const window = new BrowserWindow({
    ...options,
    show: false,
    title: APP_NAME,
    backgroundColor: FRAME_GROUND,
    ...titleBarOptions(process.platform),
    ...(isMac ? {} : { icon: windowIcon() }),
    webPreferences: {
      partition,
      preload: join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      // Only runs the preload in the page's frames, which hears the presses there; the sandbox
      // keeps Node out of every one.
      nodeIntegrationInSubFrames: true,
      webSecurity: true,
      spellcheck: true,
      navigateOnDragDrop: false,
      devTools: !app.isPackaged,
    },
  });
  // The application menu opens from the page's menu button (`showMenu`); a menu bar row would sit
  // under the page's own title bar.
  if (!isMac) window.setMenuBarVisibility(false);
  window.on("page-title-updated", (event, title) => {
    event.preventDefault();
    window.setTitle(titleFor(id, title));
  });
  return window;
}

/** Opens a window for company `id` on the company's own session; `visible` shows it once drawn. */
function createSlot(id: string, visible: boolean): Slot {
  const place = placeFor(id);
  const window = companyWindow(id, {
    ...(place
      ? { x: place.x, y: place.y, width: place.width, height: place.height }
      : DEFAULT_SIZE),
    minWidth: 380,
    minHeight: 560,
  });
  const slot: Slot = {
    id,
    window,
    hiddenAt: visible ? null : Date.now(),
    setup: { mode: "first", prefill: "", flow: null },
    attention: EMPTY_ATTENTION,
    rest: null,
    shown: visible,
    resting: false,
    children: 0,
    dark: null,
    language: null,
  };
  slots.set(id, slot);
  // The Window menu lists the companies itself; the system's list of windows would repeat them.
  if (isMac) window.excludedFromShownWindowsMenu = true;
  window.once("ready-to-show", () => {
    if (!visible) return;
    if (lock.locked) return void covered.add(window);
    if (place?.maximized) window.maximize();
    window.show();
  });
  if (!visible && place?.maximized) window.once("show", () => window.maximize());
  rememberBounds(slot);
  window.on("hide", () => markAway(slot));
  window.on("minimize", () => markAway(slot));
  window.on("show", () => tellWhenBack(slot));
  window.on("restore", () => tellWhenBack(slot));
  window.on("focus", () => focused(slot));
  window.on("close", (event) => closeSlot(slot, event));
  window.on("closed", () => {
    // A page that closed to free its memory leaves its notes to the company's follower.
    if (!slot.resting) notesOf(id).clear();
    closeRing(id);
    installs.get(id)?.cancel();
    installs.delete(id);
    if (slots.get(id) === slot) slots.delete(id);
    if (!quitting) showAttention();
  });

  const contents = window.webContents;
  contents.on("did-fail-load", (_event, code, _description, url, isMainFrame) => {
    if (!isMainFrame || code === ABORTED) return;
    const server = serverOf(slot);
    // A company that does not answer shows so in its own window, without raising a hidden one.
    if (server !== null && originOf(url) === server)
      showSetup(slot, "offline", "", window.isVisible());
  });
  // A proxy or tunnel in front of a company that is down answers with an error page of its own,
  // such as an empty 502 while a development server starts, and that page loads like any other.
  contents.on("did-navigate", (_event, url, code) => {
    clearAttention(slot);
    slot.rest = null;
    const server = serverOf(slot);
    const failed = code >= 500 && server !== null && originOf(url) === server;
    // A sandboxed document never stays as the window's page, however the window came to it.
    if (failed || !isShellPage(pageOriginOf(contents), originsOf({ server })))
      showSetup(slot, "offline", "", window.isVisible());
  });
  recoverPage(window, () =>
    showSetup(slot, serverOf(slot) ? "crashed" : slot.setup.mode, "", window.isVisible()),
  );
  contents.on("did-create-window", (child) => {
    slot.children += 1;
    child.once("closed", () => {
      slot.children -= 1;
    });
    guardSignInWindow(child, hostOf(serverOf(slot) ?? ""));
  });
  return slot;
}

/** The path of its company the page in `contents` shows, or null while it shows none. */
function pathIn(contents: WebContents, server: string | null): string | null {
  const url = contents.getURL();
  if (server === null || pageOriginOf(contents) !== server || !URL.canParse(url)) return null;
  const { pathname, search } = new URL(url);
  return pathname + search;
}

/** Quick chat's window opens over whatever the person is in, on the screen the pointer is on. */
function quickPlace(): { x: number; y: number } {
  const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  return {
    x: Math.round(workArea.x + (workArea.width - ASIDE_SIZE.width) / 2),
    y: Math.round(workArea.y + Math.max(0, workArea.height - ASIDE_SIZE.height) / 3),
  };
}

const asides = new Asides({
  create: (id, kind) => {
    const quick = kind === "quick";
    const window = companyWindow(id, {
      ...ASIDE_SIZE,
      ...(quick ? quickPlace() : {}),
      fullscreenable: false,
      maximizable: false,
      ...(quick ? { skipTaskbar: true } : {}),
      // A panel takes the keyboard without bringing the app's other windows over the person's work.
      ...(quick && isMac ? { type: "panel" } : {}),
    });
    if (quick && isMac)
      window.setVisibleOnAllWorkspaces(true, {
        visibleOnFullScreen: true,
        skipTransformProcessType: true,
      });
    const contents = window.webContents;
    // The company's own window says what is wrong and waits for the server; this one has no room.
    const giveUp = () => {
      if (window.isDestroyed()) return;
      openIn(id, "/");
      window.destroy();
    };
    contents.on("did-fail-load", (_event, code, _description, _url, isMainFrame) => {
      if (isMainFrame && code !== ABORTED) giveUp();
    });
    contents.on("did-navigate", (_event, _url, code) => {
      if (code >= 500 || pageOriginOf(contents) !== companyOf(id)?.server) giveUp();
    });
    recoverPage(window, giveUp);
    contents.on("did-create-window", (child) =>
      guardSignInWindow(child, hostOf(companyOf(id)?.server ?? "")),
    );
    // As with a company's window, Linux may show no tray icon to bring a hidden Novogent back.
    const leave = () => {
      const open = BrowserWindow.getAllWindows().some(
        (each) => !each.isDestroyed() && (each.isVisible() || each.isMinimized()),
      );
      if (process.platform !== "linux" || open || lock.locked || quitting) return;
      if (!screens.running) app.quit();
    };
    window.on("hide", leave);
    window.on("closed", leave);
    return window;
  },
  pathOf: ({ company, window }) => {
    const path = pathIn(window.webContents, companyOf(company)?.server ?? null);
    return path && (chatPath(path) ?? path);
  },
  go: ({ window }, path) => window.webContents.send(CHANNELS.open, { path, focus: true }),
  load: ({ company, window }, path) => {
    const server = companyOf(company)?.server;
    if (server) void window.loadURL(new URL(path, server).href).catch(() => undefined);
  },
  show: ({ window }) =>
    lock.pass(() => {
      if (window.isDestroyed()) return;
      if (window.isMinimized()) window.restore();
      window.show();
      window.focus();
    }),
  quitting: () => quitting,
});

/** Opens a chat of a company in a window of its own. */
function openChatWindow(id: string, raw: unknown): void {
  const path = typeof raw === "string" ? chatPath(raw) : null;
  if (path !== null && companyOf(id)) asides.openChat(id, path);
}

/** The windows the lock took away, which come back with it. */
const covered = new Set<BrowserWindow>();

/** Takes a window from the screen, out of full screen first: a Mac would leave its space black. */
function cover(window: BrowserWindow): void {
  if (trayPanel?.is(window)) return;
  covered.add(window);
  const slot = slotOf(window.webContents);
  const hide = () => {
    if (window.isDestroyed()) return;
    if (slot) hideSlot(slot);
    else window.hide();
  };
  if (!window.isFullScreen()) return hide();
  window.once("leave-full-screen", hide);
  window.setFullScreen(false);
}

/**
 * Asks the Mac who is there. Where Touch ID does not answer (a closed lid, too many tries), the way
 * out is to sign in to Novogent again, which nobody can do for the person either.
 */
async function verifyPerson(): Promise<boolean> {
  const { t } = strings;
  try {
    await systemPreferences.promptTouchID(t("lock.reason"));
    return true;
  } catch {
    const { response } = await dialog.showMessageBox({
      type: "info",
      message: t("lock.title"),
      detail: t("lock.detail"),
      buttons: [t("lock.again"), t("lock.signIn"), t("lock.cancel")],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
    });
    if (response === 0) return verifyPerson();
    if (response !== 1) return false;
    await forgetSignIns();
    return true;
  }
}

/** Signs this app out of every company and closes what shows one, leaving the companies in the app. */
async function forgetSignIns(): Promise<void> {
  // First, so that no Bot's command runs on while the sessions are cleared.
  devices?.stopEverything();
  settings.update({
    companies: companies().map((company) => {
      const left = { ...company };
      delete left.follow;
      return left;
    }),
  });
  await Promise.all(
    companies().map(async ({ id }) => {
      stopFollowing(id);
      asides.closeOf(id);
      const slot = slots.get(id);
      if (slot && live(slot)) slot.window.destroy();
      notesOf(id).clear();
      leftAt.delete(id);
      await session.fromPartition(partitionOf(id)).clearData();
    }),
  );
  devices?.forget();
}

const lock = new AppLock({
  after: () => settings.read().lockAfter ?? null,
  verify: verifyPerson,
  hide: () => {
    screens.cancel();
    trayPanel?.close();
    trayPictures.clear();
    for (const window of BrowserWindow.getAllWindows())
      if (window.isVisible() || window.isMinimized()) cover(window);
    for (const notes of companyNotes.values()) notes.clear();
    for (const id of rings.keys()) closeRing(id);
    if (tray) showAttention();
  },
  restore: () => {
    for (const window of covered) if (!window.isDestroyed()) window.show();
    covered.clear();
    showAttention();
  },
});

/** Runs what a menu, the tray, a key or a link asks for once the app is unlocked. */
const behindLock =
  <A extends unknown[]>(act: (...given: A) => unknown) =>
  (...given: A): void =>
    lock.pass(() => void act(...given));

/** Touch ID is a Mac's; a lock set on a Mac whose sensor is away now can still be turned off. */
function lockState(): LockState | null {
  const after = settings.read().lockAfter ?? null;
  if (!isMac || (after === null && !systemPreferences.canPromptTouchID())) return null;
  return { after };
}

/**
 * A company's window hides on close and its page goes on, so its tray count and notes keep
 * coming; an address page holding no company closes for good. Linux quits with its last visible
 * window, because many Linux desktops show no tray icon to bring a hidden one back.
 */
function closeSlot(slot: Slot, event: Electron.Event): void {
  if (quitting) return;
  const { window } = slot;
  const othersVisible =
    [...slots.values()].some(
      (other) => other !== slot && live(other) && other.window.isVisible(),
    ) || asides.list().some((aside) => aside.window.isVisible());
  if (process.platform === "linux" && !othersVisible) {
    event.preventDefault();
    app.quit();
    return;
  }
  if (!companyOf(slot.id)) return;
  event.preventDefault();
  if (!window.isFullScreen()) return hideSlot(slot);
  window.once("leave-full-screen", () => hideSlot(slot));
  window.setFullScreen(false);
}

const labelOf = (company: Company): string =>
  shellLabel(company, looks.get(company.id)?.name, companies().length > 1);

/** With several companies a window's title names its company, so window lists tell them apart. */
function titleFor(id: string, title: string): string {
  const company = companyOf(id);
  return company && companies().length > 1 ? `${pageText(title)} · ${labelOf(company)}` : title;
}

function retitle(): void {
  for (const slot of slots.values()) {
    if (!live(slot) || slot.window.webContents.isLoading()) continue;
    slot.window.setTitle(titleFor(slot.id, slot.window.webContents.getTitle()));
  }
}

// A programmatic hide and show can change visibility on macOS without either window event.
function markAway(slot: Slot) {
  slot.hiddenAt ??= Date.now();
  keepFollow(slot);
}

function hideSlot(slot: Slot) {
  markAway(slot);
  slot.window.hide();
}

function tellWhenBack(slot: Slot) {
  slot.shown = true;
  if (slot.hiddenAt === null) return;
  const wake: Wake = { reason: "shown", awayMs: Date.now() - slot.hiddenAt };
  slot.hiddenAt = null;
  slot.window.webContents.send(CHANNELS.wake, wake);
}

/**
 * Loads a page of the window's company and asks the company itself whether it answers. A page
 * the web app's service worker keeps loads from that worker's cache while the server is down, so
 * the load alone would succeed and leave the window on a page with nothing behind it.
 */
function loadCompany(slot: Slot, url: string): void {
  // A failed load shows the address page through `did-fail-load`; here it only ends the wait.
  const loaded = slot.window.loadURL(url).catch(() => undefined);
  const server = serverOf(slot);
  if (server === null) return;
  const probe = probeServer([server], (target, init) => net.fetch(target, init));
  // The window's address is the page's only once the load has ended, however fast the answer.
  void Promise.all([probe, loaded]).then(([probed]) => {
    if (probed.ok || !live(slot) || serverOf(slot) !== server) return;
    // The person may have moved on, or the failed load has shown the address page already.
    if (pageOriginOf(slot.window.webContents) !== server) return;
    showSetup(slot, "offline", "", slot.window.isVisible());
  });
}

/** Opens a company's window on `path`, else on the page its window was left on, else on its home. */
function openCompany(company: Company, visible: boolean, path?: string): Slot {
  const slot = createSlot(company.id, visible);
  loadCompany(slot, new URL(path ?? leftAt.get(company.id) ?? "/", company.server).href);
  leftAt.delete(company.id);
  return slot;
}

/** Keeps what following the company without its page needs, for now and for the next start. */
function keepFollow(slot: Slot): void {
  const company = companyOf(slot.id);
  if (!company || !slot.rest) return;
  const follow: Follow = {
    seen: slot.rest.seen ?? {},
    ...(slot.language ? { language: slot.language } : {}),
  };
  if (JSON.stringify(company.follow) === JSON.stringify(follow)) return;
  settings.update({
    companies: companies().map((each) => (each.id === slot.id ? { ...each, follow } : each)),
  });
}

/** Follows a company from the main process, over the session its window signs in with. */
function followCompany(company: Company): CompanyFollower {
  const running = followers.get(company.id);
  if (running?.server === company.server) return running;
  running?.stop();
  const { id, server, follow } = company;
  const ses = session.fromPartition(partitionOf(id));
  prepareSession(ses, id);
  const follower = new CompanyFollower({
    server,
    fetch: (url, init) => ses.fetch(url, init),
    seen: follow?.seen ?? {},
    language: follow?.language ?? strings.language,
    attention: () => showAttention(),
    note: (note) => {
      // While its page is still there, the page tells.
      if (!slots.has(id)) showNote(id, server, note);
    },
    ring: (ring) => {
      if (!slots.has(id)) showRing(id, server, ring);
    },
    look: (look) => {
      if (isCompanyLook(look)) setLook(id, look);
    },
    signedOut: () => {
      if (!slots.has(id)) notesOf(id).clear();
      showAttention();
    },
  });
  followers.set(id, follower);
  return follower;
}

function stopFollowing(id: string): void {
  followers.get(id)?.stop();
  followers.delete(id);
}

/** Whether a hidden window may give up its page now: nothing of the person's goes on in it. */
function mayRest(slot: Slot): boolean {
  if (!live(slot) || slot.window.isVisible() || slot.managementOrigin || screens.running)
    return false;
  const company = companyOf(slot.id);
  // The company in front keeps its page, for quick chat and the way back to the app.
  if (!company || frontCompany(settings.read())?.id === slot.id) return false;
  if (asides.list(slot.id).some((aside) => aside.window.isVisible())) return false;
  if (!slot.rest || slot.rest.busy || slot.children > 0 || installs.get(slot.id)?.running)
    return false;
  const contents = slot.window.webContents;
  if (pageOriginOf(contents) !== company.server || contents.isCurrentlyAudible()) return false;
  // A page loaded only to learn what following its company needs has done its work.
  return !slot.shown || (slot.hiddenAt !== null && Date.now() - slot.hiddenAt >= REST_AFTER_MS);
}

/** Closes a hidden window's page, about 100 MB, once the company is followed without it. */
async function restIfIdle(slot: Slot): Promise<void> {
  if (slot.resting || !mayRest(slot)) return;
  slot.resting = true;
  keepFollow(slot);
  const company = companyOf(slot.id);
  if (company) {
    const follower = followCompany(company);
    await follower.ready;
    // The person may have come back, or the company gone, while the follower caught up.
    if (mayRest(slot) && followers.get(slot.id) === follower) {
      const { pathname, search, hash } = new URL(slot.window.webContents.getURL());
      if (slot.shown) leftAt.set(slot.id, pathname + search + hash);
      slot.window.destroy();
      showAttention();
      return;
    }
  }
  slot.resting = false;
  if (live(slot) && slot.attention !== EMPTY_ATTENTION) stopFollowing(slot.id);
}

/** The window on the address page for a company not added yet, if one is open. */
const addingSlot = (): Slot | null =>
  [...slots.values()].find((slot) => live(slot) && companyOf(slot.id) === null) ?? null;

/**
 * The address page for another company (or the first): one window at a time, on a session of
 * its own, which becomes that company's window once it connects.
 */
function addCompany(prefill = ""): Slot {
  const slot = addingSlot() ?? createSlot(randomUUID(), false);
  showSetup(slot, companies().length === 0 ? "first" : "add", prefill);
  return slot;
}

/** The front company's window when it is open; never opens one. */
function frontSlotIfOpen(): Slot | null {
  const front = frontCompany(settings.read());
  const slot = front ? slots.get(front.id) : undefined;
  return slot && live(slot) ? slot : null;
}

/**
 * The window menus, the tray, links and quick chat act on: the company whose window was in
 * front last, opened if needed, or the address page before the first company.
 */
function frontSlot(): Slot {
  const open = frontSlotIfOpen();
  if (open) return open;
  const front = frontCompany(settings.read());
  if (front) return openCompany(front, false);
  return addingSlot() ?? addCompany();
}

/** How long the system may take to give a window the focus `present` asked for. */
const FOCUS_MS = 1000;
/** The window asked for last, until it has the focus. */
let asked: { slot: Slot; at: number } | null = null;

/**
 * A window has the focus. macOS activates the app after `present` returns and can then focus a
 * window asked for before the last one, so that one hands the focus on, once.
 */
function focused(slot: Slot): void {
  const last = asked;
  asked = null;
  const late = last && last.slot !== slot && Date.now() - last.at < FOCUS_MS;
  if (late && live(last.slot) && last.slot.window.isVisible()) return last.slot.window.focus();
  markFront(slot);
}

/** The company whose window the person used last is the one in front, and its language the menus'. */
function markFront(slot: Slot): void {
  // While the app quits, the system focuses whichever window closes last, which the person did not.
  if (quitting || !companyOf(slot.id)) return;
  if (slot.language) speak(slot.language);
  if (settings.read().front === slot.id) return;
  settings.update({ front: slot.id });
  showMenus();
}

/** The menus, the tray and the address page in `language`, the company in front's. */
function speak(language: Language): void {
  if (language === strings.language && settings.read().language === language) return;
  settings.update({ language });
  void createStrings(language).then((next) => {
    // A later company in front may have asked for another language meanwhile.
    if (settings.read().language !== language) return;
    strings = next;
    showMenus();
  });
}

/** A company's window to the front, and that company in front of the menus, without waiting on focus. */
function present(slot: Slot): void {
  if (lock.locked) return lock.pass(() => live(slot) && present(slot));
  const { window } = slot;
  if (window.isMinimized()) window.restore();
  asked = { slot, at: Date.now() };
  window.show();
  tellWhenBack(slot);
  window.focus();
  if (isMac) app.focus({ steal: true });
  if (window.isFocused()) asked = null;
  markFront(slot);
}

/**
 * Another company from the switcher in a company's page: it takes that window's place, so the
 * switch feels like one window changing company, unless the person keeps it open beside this one.
 * The Window menu and the tray bring a window forward instead, as a window list does.
 */
function switchCompany(from: Slot, id: string): void {
  const company = companyOf(id);
  if (!company || id === from.id) return;
  const open = slots.get(id);
  const to = open && live(open) ? open : openCompany(company, false);
  if (to.window.isVisible() || !from.window.isVisible()) return present(to);
  const { window } = from;
  if (window.isFullScreen()) to.window.setFullScreen(true);
  else {
    to.window.setBounds(window.getNormalBounds());
    if (window.isMaximized()) to.window.maximize();
    else if (to.window.isMaximized()) to.window.unmaximize();
  }
  present(to);
  hideSlot(from);
}

/**
 * Another company in a window of its own beside this one, from the switcher's "Open in a new
 * window". A window already showing comes forward. A hidden one keeps a place of its own, but one
 * that would cover this window (a switch in place gave it this window's place) opens a step beside
 * it instead, never maximized or full screen over it.
 */
function openBeside(from: Slot, id: string): void {
  const company = companyOf(id);
  if (!company || id === from.id) return;
  const open = slots.get(id);
  const to = open && live(open) ? open : openCompany(company, false);
  const { window } = to;
  if (!window.isVisible()) {
    const here = from.window.getNormalBounds();
    const there = window.getNormalBounds();
    const covers =
      window.isFullScreen() || window.isMaximized() || (there.x === here.x && there.y === here.y);
    if (covers) {
      if (window.isFullScreen()) window.setFullScreen(false);
      if (window.isMaximized()) window.unmaximize();
      const area = screen.getDisplayMatching(here).workArea;
      const [width = 0, height = 0] = window.getMinimumSize();
      window.setBounds(besideBounds({ ...here, maximized: false }, area, { width, height }));
    }
  }
  present(to);
}

function showSetup(
  slot: Slot,
  mode: SetupMode,
  prefill = "",
  bring = true,
  flow: InstallFlow | null = null,
): void {
  clearAttention(slot);
  slot.setup = { mode, prefill, flow };
  void slot.window.loadURL(SETUP_URL);
  if (ready && bring) present(slot);
}

/**
 * Back from the address page: to this window's company, or, for a company not added, the page
 * closes and the company in front comes back. The first company has nowhere to go back to.
 */
function leaveSetup(slot: Slot): void {
  const server = serverOf(slot);
  if (server !== null) {
    loadCompany(slot, `${server}/`);
    return;
  }
  if (companies().length === 0) return;
  slot.window.destroy();
  present(frontSlot());
}

/**
 * Another company in the address page's place. The page of a company not added closes, and one that
 * asks for a new address goes back to its company; one that waits for an answer goes on waiting.
 */
function leaveSetupFor(slot: Slot, id: string): void {
  const company = companyOf(id);
  if (!company || id === slot.id) return;
  if (companyOf(slot.id)) {
    switchCompany(slot, id);
    if (slot.setup.mode !== "offline") leaveSetup(slot);
    return;
  }
  const open = slots.get(id);
  const to = open && live(open) ? open : openCompany(company, false);
  slot.window.destroy();
  present(to);
}

/** The installation on this computer as its installer recorded it, or null when there is none. */
function localInstall(): InstallState | null {
  try {
    return readInstallation(layoutOf(localHome(app.isPackaged)));
  } catch {
    return null;
  }
}

function localWorkspaces(state: InstallState) {
  try {
    return readWorkspaces(localHome(app.isPackaged), state.port).map(({ id }) =>
      workspaceOrigin(id, state.port),
    );
  } catch {
    return [];
  }
}

function localFiles(id: string) {
  const state = localInstall();
  const company = companyOf(id);
  if (!company || !state) return null;
  const root = join(localHome(app.isPackaged), "workspaces");
  if (company.local && company.server === localAddress(state))
    return { workspace: state.workspace, allows: (file: string) => !insideFolder(root, file) };
  if (!localWorkspaces(state).includes(company.server)) return null;
  const home = join(root, new URL(company.server).hostname.split(".")[0] ?? "");
  const workspace = join(home, "workspace");
  return {
    workspace,
    allows: (file: string) =>
      insideFolder(workspace, file) || insideFolder(join(home, "hermes"), file),
  };
}

/** The `novogent` package the app carries, which its installer puts on this computer. */
const bundledPackage = (): string =>
  app.isPackaged
    ? join(process.resourcesPath, "novogent")
    : join(app.getAppPath(), "..", "cli", "dist", "package");

/**
 * Runs an installer flow for the window's installer page. A flow that already runs there shows
 * the page what it showed so far instead, for a page that loaded again.
 */
async function startInstall(slot: Slot, flow: InstallFlow): Promise<void> {
  const running = installs.get(slot.id);
  if (running?.running) return running.replay();
  const session = new InstallSession(await createTranslate(strings.language, "app"), (event) => {
    if (live(slot)) slot.window.webContents.send(CHANNELS.installEvent, event);
  });
  installs.set(slot.id, session);
  // A page that loads again while the flow runs asks for it again and is shown what it missed.
  slot.setup.flow = flow;
  const source = bundledPackage();
  if (existsSync(join(source, "package.json")))
    await runFlow(flow, session, {
      home: localHome(app.isPackaged),
      source,
      language: strings.language,
    });
  else session.emit({ kind: "end", ok: false, message: strings.t("setup.noPackage"), open: false });
  slot.setup.flow = null;
  followLocalInstall();
  updates.refreshLocal();
  showMenus();
}

/**
 * The menu's "This computer's Novogent": the flow runs on the installer page of the window of the
 * company that is this computer's Novogent, else of the address page for a new company.
 */
function runOnComputer(flow: InstallFlow): void {
  const state = localInstall();
  const here = state ? localAddress(state) : null;
  const company = here
    ? companies().find((each) => each.local === true || each.server === here)
    : undefined;
  const open = company ? slots.get(company.id) : undefined;
  const slot = company
    ? open && live(open)
      ? open
      : openCompany(company, false)
    : (addingSlot() ?? createSlot(randomUUID(), false));
  const mode: SetupMode = company ? "change" : companies().length === 0 ? "first" : "add";
  showSetup(slot, mode, "", true, flow);
}

/** The company of the app that is this computer's Novogent, or null while the app has none. */
const localCompany = (): Company | null => companies().find((company) => company.local) ?? null;

/** The web app's page that names, creates and opens a new workspace. */
const CREATE_WORKSPACE_PAGE = "/welcome/workspace";

/**
 * Opens a page that creates or opens this computer's workspaces, at its localhost address: only a
 * page there may open one (`workspaceLink`).
 */
function showWorkspaces(
  slot: Slot,
  state: InstallState,
  page: "/settings/server#workspaces" | typeof CREATE_WORKSPACE_PAGE,
): void {
  const origin = `http://localhost:${state.port}`;
  slot.managementOrigin = origin;
  loadCompany(slot, origin + page);
}

/** The origin this computer opens its own Novogent at: its HTTPS address, else localhost. */
function localAddress(state: InstallState): string {
  const url = planOf(state).url;
  return url.startsWith("https://") ? new URL(url).origin : `http://localhost:${state.port}`;
}

/**
 * Opens the Novogent on this computer in the window, as a company of the app: with the owner code
 * in the link while the installation waits for its first account, so the owner signs up at once.
 */
async function openLocal(slot: Slot, startup: boolean | null): Promise<ConnectResult> {
  const state = localInstall();
  if (!state) return { ok: false, problem: "unreachable", host: "localhost" };
  const here = localAddress(state);
  const layout = layoutOf(localHome(app.isPackaged));
  // Any program can answer on the port of a server that is down; the owner code goes only to the
  // one that proves it is this installation.
  if ((await waitForServer(layout, state.port, 3_000)) === null)
    return { ok: false, problem: "unreachable", host: hostOf(here) };
  const probed = await probeServer([here], (url, init) => net.fetch(url, init));
  if (!probed.ok) return { ok: false, problem: probed.problem, host: hostOf(here) };
  const code = readOwnerCode(layout.ownerCode);
  const waiting = code !== null && (await waitsForOwner(state.port)) === true;
  const link = waiting ? setupLink(probed.origin, code) : null;
  return connectTo(slot, probed.origin, link, startup, true);
}

/**
 * Moves the company that is this computer's Novogent to where its installation answers now, since
 * a reinstall can move its port; its window, when open, loads the new address.
 */
function followLocalInstall(): void {
  const state = localInstall();
  if (!state) return;
  const before = companies();
  const after = followLocal(before, localAddress(state), localWorkspaces(state));
  if (after === before) return;
  settings.update({ companies: [...after] });
  for (const moved of after) {
    if (before.some((company) => company === moved)) continue;
    asides.closeOf(moved.id);
    const slot = slots.get(moved.id);
    if (!slot || !live(slot)) {
      if (followers.has(moved.id)) followCompany(moved);
      continue;
    }
    delete slot.managementOrigin;
    loadCompany(slot, `${moved.server}/`);
  }
}

/** This copy's updater: none in a development run or in a package the release channel does not serve. */
function selfUpdater(): AppUpdater | null {
  if (!app.isPackaged) return null;
  return autoUpdater.isUpdaterActive() ? autoUpdater : null;
}

const menuUpdateOf = (status: UpdateStatus): "check" | "install" | null =>
  updateOffered(status) ? "install" : status.supported ? "check" : null;

/**
 * Tells one company's page, or every one, where the update stands. This computer's Novogent is
 * its own page's matter, so no other company hears of it, offers its update or starts it.
 */
function tellUpdate(to?: Slot): void {
  const status = updates.read();
  const elsewhere: UpdateStatus = { ...status, installed: false, local: null };
  for (const slot of to ? [to] : slots.values()) {
    if (live(slot))
      slot.window.webContents.send(CHANNELS.update, onThisComputer(slot.id) ? status : elsewhere);
  }
}

/**
 * The person's one click. A downloaded version of the app restarts into itself, and the new app
 * updates this computer's Novogent as it starts; with the app current, this computer's Novogent
 * updates now, on its window's installer page. `from` is the page that asks, null for the menu: a
 * company elsewhere restarts the app and nothing more.
 */
function installUpdate(from: Slot | null): boolean {
  const action = updates.action(from === null || onThisComputer(from.id));
  if (action.app) {
    if (action.local) settings.update({ updateLocal: true });
    // Windows that hide on close would keep the app from quitting for the installer.
    quitting = true;
    updates.quitAndInstall();
    return true;
  }
  if (action.local) runOnComputer("update");
  return action.local;
}

/** What Novogent this is, and the way back to normal drawing while the slower one is on. */
async function showAbout(): Promise<void> {
  if (!graphics.slow) return app.showAboutPanel();
  const { t } = strings;
  const { response } = await dialog.showMessageBox({
    type: "info",
    message: t("graphics.about", { name: APP_NAME, version: app.getVersion() }),
    detail: t("graphics.slow"),
    buttons: [t("graphics.ok"), t("graphics.normal")],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
  });
  if (response !== 1) return;
  quitting = true;
  for (const slot of slots.values()) if (live(slot)) keepFollow(slot);
  for (const install of installs.values()) install.cancel();
  devices?.stopEverything();
  graphics.drawNormally();
}

/** The menu's update item: installs the update waiting, else checks and says what it found. */
async function askForUpdates(): Promise<void> {
  if (updateOffered(updates.read())) {
    installUpdate(null);
    return;
  }
  const found = await updates.check();
  if (found === "unsupported") return;
  const { t } = strings;
  const message =
    found === "latest"
      ? t("updates.latest", { version: app.getVersion() })
      : found === "found"
        ? t("updates.found", { version: updates.read().next ?? "" })
        : t("updates.failed");
  const options: Electron.MessageBoxOptions = {
    type: found === "failed" ? "warning" : "info",
    message,
    buttons: [t("updates.ok")],
  };
  const slot = frontSlotIfOpen();
  await (slot ? dialog.showMessageBox(slot.window, options) : dialog.showMessageBox(options));
}

/**
 * Makes `origin` the window's company and opens it, at `link` when one is given. A company the app
 * has already comes forward in its own window instead of a second one. `local` marks it as the
 * Novogent on this computer.
 */
function connectTo(
  slot: Slot,
  origin: string,
  link: string | null,
  startup: unknown,
  local = false,
): ConnectResult {
  if (!live(slot)) return { ok: true };
  const known = companies().find((company) => company.server === origin);
  if (known && known.id !== slot.id) {
    if (local) settings.update({ companies: markLocal(companies(), known.id) });
    leaveSetup(slot);
    const to = slots.get(known.id) ?? openCompany(known, false);
    if (link) loadCompany(to, link);
    present(to);
    return { ok: true };
  }
  delete slot.managementOrigin;
  // What the company's chat windows show is at the address it moved from.
  if (companyOf(slot.id)?.server !== origin) asides.closeOf(slot.id);
  const added = withCompany(companies(), slot.id, origin);
  settings.update({ companies: local ? markLocal(added, slot.id) : added, front: slot.id });
  // The first run's answer counts once its company connects; until then nothing changes.
  if (slot.setup.mode === "first" && typeof startup === "boolean") loginItem?.set(startup);
  showMenus();
  loadCompany(slot, link ?? `${origin}/`);
  return { ok: true };
}

/** Takes a company out of the app: its window closes and its session, sign-in included, is cleared. */
function removeCompany(id: string): void {
  const { front } = settings.read();
  settings.update({
    companies: withoutCompany(companies(), id),
    front: front === id ? undefined : front,
  });
  const slot = slots.get(id);
  if (slot && live(slot)) slot.window.destroy();
  asides.closeOf(id);
  stopFollowing(id);
  notesOf(id).clear();
  companyNotes.delete(id);
  looks.delete(id);
  leftAt.delete(id);
  void session
    .fromPartition(partitionOf(id))
    .clearData()
    .catch(() => undefined);
  showMenus();
  present(frontSlot());
}

/** Opens `path` of a company, in its window when it has one, else in a new one. */
function openIn(id: string, path: string): void {
  const company = companyOf(id);
  const slot = slots.get(id);
  if (slot && live(slot)) openPath(slot, path);
  else if (company) present(openCompany(company, false, path));
}

/**
 * Opens a page of a company's Novogent: through the page's own router when it is already up, so
 * nothing reloads, or by loading it. `focus` puts the cursor in the chat's composer.
 */
function openPath(slot: Slot, path: string, focus = false): void {
  present(slot);
  const server = serverOf(slot);
  if (server === null) return;
  const contents = slot.window.webContents;
  if (pageOriginOf(contents) === server && !contents.isLoading()) {
    contents.send(CHANNELS.open, { path, focus });
  } else {
    loadCompany(slot, new URL(path, server).href);
  }
}

let lastQuickChat = 0;

/**
 * The quick chat: the front company's main Bot's chat in a small window over whatever the person is
 * in, with the cursor in its composer. Pressed again over it, the window goes away.
 */
function quickChat(): void {
  // A menu accelerator and the global shortcut can both fire for one key press.
  const now = Date.now();
  if (now - lastQuickChat < 400) return;
  lastQuickChat = now;
  const front = frontCompany(settings.read());
  // Before the company has said which Bot quick chat opens, it just brings Novogent forward.
  const bot = front && attentionOf(front.id).quickChat;
  if (!bot) return openPath(frontSlot(), "/");
  asides.quick(front.id, botChatPath(bot.id));
}

const screens = new Screens({
  directory: __dirname,
  strings: () => strings,
  background: () => windowBackground(nativeTheme.shouldUseDarkColors),
  told: () => settings.read().screenAsked === true,
  tell: () => void settings.update({ screenAsked: true }),
  closePanel: () => trayPanel?.close(),
  locked: () => lock.locked,
  keep: (window) => void covered.add(window),
  quitting: () => quitting,
});
/** The shortcut that shows the screen, once the system gave it to this app. */
let screenKeys: string | null = null;
/** The picture the shortcut took, until the page it is for asks. */
const pictures = new WeakMap<WebContents, Uint8Array>();

/** "Show the screen" from the shortcut or the menu: the picture goes into the quick chat, unsent. */
async function showScreen(): Promise<void> {
  if (!frontCompany(settings.read())) return openPath(frontSlot(), "/");
  const answer = await screens.take();
  if (!answer.ok) {
    if (answer.problem === "cancelled") return;
    const { t } = strings;
    await dialog.showMessageBox({
      type: "info",
      message: t(`screen.${answer.problem}`),
      buttons: [t("screen.ok")],
    });
    return;
  }
  const front = frontCompany(settings.read());
  const bot = front && attentionOf(front.id).quickChat;
  let contents: WebContents;
  if (bot) contents = asides.bringQuick(front.id, botChatPath(bot.id)).window.webContents;
  else {
    const slot = frontSlot();
    openPath(slot, "/");
    contents = slot.window.webContents;
  }
  pictures.set(contents, answer.png);
  contents.send(CHANNELS.picture);
}

/**
 * A connection's sign-in, in a window of its own that shows whose page it is and follows web
 * pages. Until it has an address its page is `opener`'s, the host of the company that opened it.
 */
function guardSignInWindow(window: BrowserWindow, opener: string): void {
  const contents = window.webContents;
  signInWindows.add(contents);
  window.setMenuBarVisibility(false);
  const title = () => {
    const url = contents.getURL();
    window.setTitle((URL.canParse(url) && new URL(url).host) || opener);
  };
  contents.on("page-title-updated", (event) => {
    event.preventDefault();
    title();
  });
  contents.on("did-navigate", title);
}

function guardContents(contents: WebContents): void {
  contents.on("will-attach-webview", (event) => event.preventDefault());

  contents.setWindowOpenHandler(({ url, frameName }) => {
    const holder = holderOf(contents);
    if (!holder) {
      // A sign-in page's own pop-ups belong in the browser.
      if (isExternal(url) && takePress(contents, OPEN_WITHIN_MS)) void shell.openExternal(url);
      return { action: "deny" };
    }
    switch (windowOpen(url, newWindows.take(contents, frameName, url), originsOf(holder))) {
      case "sign-in":
        return {
          action: "allow",
          overrideBrowserWindowOptions: {
            width: 520,
            height: 720,
            title: hostOf(holder.server ?? ""),
            autoHideMenuBar: true,
            backgroundColor: windowBackground(
              slots.get(holder.id)?.dark ?? nativeTheme.shouldUseDarkColors,
            ),
            ...(isMac ? {} : { icon: windowIcon() }),
            // The preload hears the presses that lead on to the browser; the page gets no API.
            webPreferences: {
              preload: join(__dirname, "preload.cjs"),
              contextIsolation: true,
              sandbox: true,
              nodeIntegration: false,
              nodeIntegrationInSubFrames: true,
            },
          },
        };
      case "in-app": {
        // Through the page's own router, never a load: whatever is at the address, it shows
        // inside the company's page or not at all.
        const { pathname, search, hash } = new URL(url);
        const path = linkPath(pathname + search);
        if (path !== null && pageOriginOf(contents) === holder.server)
          contents.send(CHANNELS.open, { path: path + hash, focus: false });
        return { action: "deny" };
      }
      case "external":
        void shell.openExternal(url);
        return { action: "deny" };
      case "block":
        return { action: "deny" };
    }
  });

  const stay = (event: Electron.Event<{ url: string; isMainFrame: boolean }>, opened: boolean) => {
    if (!event.isMainFrame) return;
    const { url } = event;
    if (signInWindows.has(contents)) {
      if (!signInNavigation(url)) event.preventDefault();
      return;
    }
    const verdict = mainNavigation(url, originsOf(holderOf(contents)));
    if (verdict === "allow") return;
    event.preventDefault();
    if (verdict === "external" && opened && takePress(contents, OPEN_WITHIN_MS))
      void shell.openExternal(url);
  };
  contents.on("will-navigate", (event) => stay(event, true));
  contents.on("will-redirect", (event) => stay(event, false));
  contents.on("will-frame-navigate", (event) => {
    if (event.isMainFrame || signInWindows.has(contents)) return;
    if (!frameNavigation(event.url, originsOf(holderOf(contents)))) event.preventDefault();
  });
}

const prepared = new WeakSet<Session>();

const verdictFor = ({ window, server }: Holder, permission: string, isMainFrame: boolean) =>
  permissionVerdict(permission, isMainFrame, pageOriginOf(window.webContents), server);

/** Checks what is written on a company's pages in `language` and the computer's own languages. */
function spellIn(ses: Session, language: Language): void {
  // A Mac's own checker recognizes the language.
  if (isMac) return;
  ses.setSpellCheckerLanguages(
    spellingLanguages(
      language,
      app.getPreferredSystemLanguages(),
      ses.availableSpellCheckerLanguages,
    ),
  );
}

/**
 * A session the shell's pages use: it serves the address page, a company's session (`id`) serves
 * that company's pictures from this computer while it is this computer's, and it grants permissions
 * only to a company window's own Novogent, the microphone and the camera once the person allowed
 * that company. Sign-in windows share their company's session and get none: the picture scheme
 * answers only the company's own origin.
 */
function prepareSession(ses: Session, id: string | null): void {
  if (prepared.has(ses)) return;
  prepared.add(ses);
  serveSetupPage(setupDirectory, ses);
  if (id !== null) spellIn(ses, companyOf(id)?.follow?.language ?? strings.language);
  if (id !== null)
    servePictures(ses, () => {
      const files = localFiles(id);
      const slot = slots.get(id);
      const server = slot ? serverOf(slot) : companyOf(id)?.server;
      return server && files ? { server, local: true, allows: files.allows } : null;
    });
  ses.setPermissionRequestHandler((contents, permission, callback, details) => {
    const holder = holderOf(contents);
    const verdict = holder && verdictFor(holder, permission, details.isMainFrame);
    if (!holder || verdict !== "ask") return callback(verdict === "allow");
    const types = "mediaTypes" in details ? details.mediaTypes : undefined;
    captureGrants
      .request(holder.id, capturesOf(types), contents)
      .then(callback, () => callback(false));
  });
  ses.setPermissionCheckHandler((contents, permission, _origin, details) => {
    const holder = holderOf(contents);
    const verdict = holder && verdictFor(holder, permission, details.isMainFrame);
    if (!holder || verdict !== "ask") return verdict === "allow";
    return captureGrants.granted(holder.id, capturesOf([details.mediaType ?? ""]));
  });
  ses.setDevicePermissionHandler(() => false);
}

type Sender =
  | { role: "app"; slot: Slot; server: string }
  | { role: "aside"; aside: Aside; server: string }
  | { role: "setup"; slot: Slot }
  | { role: "none" };

/**
 * Which page sent a message: only a company window's top frame counts, by the origin Chromium
 * gives the document. A sandboxed page at the company's own address has none and is nobody.
 */
function senderOf(event: IpcMainEvent | IpcMainInvokeEvent): Sender {
  const slot = slotOf(event.sender);
  const frame = event.senderFrame;
  if (!frame || frame !== event.sender.mainFrame) return { role: "none" };
  const { origin } = frame;
  const aside = asides.of(event.sender);
  if (aside) {
    const { server } = holderOfAside(aside);
    return server !== null && origin === server
      ? { role: "aside", aside, server }
      : { role: "none" };
  }
  if (!slot) return { role: "none" };
  if (origin === SETUP_ORIGIN) return { role: "setup", slot };
  const server = serverOf(slot);
  return server !== null && origin === server ? { role: "app", slot, server } : { role: "none" };
}

/**
 * The company page that sent something reaching beyond its window, or null. The preload lets such
 * a call through only for the person's press; a window nobody sees cannot have had one.
 */
function actorOf(event: IpcMainEvent | IpcMainInvokeEvent) {
  const sender = senderOf(event);
  return sender.role === "app" && inView(sender.slot) ? sender : null;
}

/** The same for what a small chat window may do as well: open a file, a page or another window. */
function anyActorOf(
  event: IpcMainEvent | IpcMainInvokeEvent,
): (Holder & { server: string }) | null {
  const { role } = senderOf(event);
  const holder = role === "app" || role === "aside" ? holderOf(event.sender) : null;
  return holder?.server && inView(holder) ? { ...holder, server: holder.server } : null;
}

/** At most this many notes a minute: pages cannot flood the notification centre. */
const NOTES_PER_MINUTE = 12;
const noteTimes: number[] = [];

function clearAttention(slot: Slot): void {
  notesOf(slot.id).clear();
  closeRing(slot.id);
  if (slot.attention === EMPTY_ATTENTION) return;
  slot.attention = EMPTY_ATTENTION;
  showAttention();
}

/** A notice belongs to the reporting page. Never carry it through a reload or sign-in. */
function activePage(slot: Slot, server: string): boolean {
  if (slots.get(slot.id) !== slot || !live(slot) || slot.attention === EMPTY_ATTENTION)
    return false;
  const contents = slot.window.webContents;
  return serverOf(slot) === server && pageOriginOf(contents) === server && !contents.isLoading();
}

/** Opens what a note or a tray item is about, where the one who reported it still stands. */
function openFromAttention(id: string, server: string, path: string): void {
  const slot = slots.get(id);
  if (!slot) {
    if (followers.get(id)?.server === server) openIn(id, path);
    return;
  }
  if (!activePage(slot, server)) return;
  present(slot);
  slot.window.webContents.send(CHANNELS.open, { path, focus: false, activeOnly: true });
}

/** Answers a decision from its note, through the company's page or its follower. */
async function answerFromNote(id: string, server: string, decision: string, choice: string) {
  const slot = slots.get(id);
  if (slot) {
    if (activePage(slot, server))
      slot.window.webContents.send(CHANNELS.answer, { decision, choice });
    return;
  }
  const follower = followers.get(id);
  if (follower?.server !== server || (await follower.answer(decision, choice))) return;
  openFromAttention(id, server, `/company/decisions/${encodeURIComponent(decision)}`);
}

/** Whether a note about `path` may show now: a page reports every change, a note is for one not in front. */
function mayShowNote(id: string, path: string): boolean {
  const window = slots.get(id)?.window;
  const inFront = window?.isVisible() && !window.isMinimized() && window.isFocused();
  if (!Notification.isSupported() || inFront || attentionOf(id) === EMPTY_ATTENTION) return false;
  if (asides.inFront(id, path)) return false;
  const now = Date.now();
  while (noteTimes.length > 0 && (noteTimes[0] ?? now) < now - 60_000) noteTimes.shift();
  return noteTimes.length < NOTES_PER_MINUTE;
}

function closeRing(id: string): void {
  const ringing = rings.get(id);
  rings.delete(id);
  ringing?.note.close();
}

/** A Bot's ringing call as a note with Answer and Decline, or null once it stopped. */
function showRing(id: string, server: string, ring: Ring | null): void {
  if (ring && rings.get(id)?.call === ring.id) return;
  closeRing(id);
  if (!ring || !mayShowNote(id, ringPath(ring, false))) return;
  const { locked } = lock;
  const note = new Notification({
    title: locked ? APP_NAME : titleFor(id, ring.title),
    body: locked ? strings.t("lock.note") : ring.body,
    silent: ring.silent,
    ...(locked
      ? {}
      : {
          actions: [ring.answer, ring.decline].map((text) => ({ type: "button" as const, text })),
        }),
    ...(isMac ? {} : { icon: windowIcon() }),
  });
  rings.set(id, { call: ring.id, note });
  noteTimes.push(Date.now());
  const take = () => {
    if (rings.get(id)?.note !== note) return false;
    closeRing(id);
    return true;
  };
  note.on("click", () => {
    if (take()) lock.pass(() => openFromAttention(id, server, ringPath(ring, false)));
  });
  note.on("action", (details) => {
    if (lock.locked || !take()) return;
    if (details.actionIndex === 0) openFromAttention(id, server, ringPath(ring, true));
    else if (details.actionIndex === 1) declineFromNote(id, server, ring.id);
  });
  note.on("close", () => {
    if (rings.get(id)?.note === note) rings.delete(id);
  });
  note.show();
}

/** Declines a call from its note, through the company's page or its follower. */
function declineFromNote(id: string, server: string, call: string): void {
  const slot = slots.get(id);
  if (slot) {
    if (activePage(slot, server)) slot.window.webContents.send(CHANNELS.decline, call);
    return;
  }
  const follower = followers.get(id);
  if (follower?.server === server) void follower.decline(call);
}

/** Tells the company that the person had not asked for the Bot's call; its settings open if that failed. */
async function denyFromNote(id: string, server: string, botId: string): Promise<void> {
  const slot = slots.get(id);
  if (slot) {
    if (activePage(slot, server)) slot.window.webContents.send(CHANNELS.notAsked, botId);
    return;
  }
  const follower = followers.get(id);
  if (follower?.server !== server || (await follower.notAsked(botId))) return;
  openFromAttention(id, server, "/settings/notifications");
}

function showNote(id: string, server: string, note: Note): void {
  if (!mayShowNote(id, notePath(note))) return;
  const decision = "decision" in note ? note.decision : undefined;
  const denied = "notAsked" in note && note.notAsked ? note.botId : undefined;
  const labels = denied
    ? [("notAsked" in note && note.notAsked) || ""]
    : (decision?.actions.map((action) => action.label) ?? []);
  // Locked, a note says only that there is one: its words and its answers wait behind the lock.
  const actions = lock.locked ? [] : labels;
  const shown = new Notification({
    title: lock.locked ? APP_NAME : titleFor(id, note.title),
    body: lock.locked ? strings.t("lock.note") : note.body,
    silent: note.silent === true,
    ...(actions.length > 0
      ? { actions: actions.map((text) => ({ type: "button" as const, text })) }
      : {}),
    ...(isMac ? {} : { icon: windowIcon() }),
  });
  const take = notesOf(id).register(note, shown);
  if (!take) return;
  noteTimes.push(Date.now());
  shown.on("click", () => {
    if (take()) lock.pass(() => openFromAttention(id, server, notePath(note)));
  });
  shown.on("action", (details) => {
    if (lock.locked || !actions[details.actionIndex]) return;
    const action = decision?.actions[details.actionIndex];
    if (denied && take()) void denyFromNote(id, server, denied);
    else if (decision && action && take()) void answerFromNote(id, server, decision.id, action.id);
  });
  shown.on("close", take);
  shown.show();
}

/** A company's look, from its page or its follower, for the menus, the tray and every switcher. */
function setLook(id: string, look: CompanyLook): void {
  const was = looks.get(id);
  const renamed = (was?.name ?? null) !== look.name;
  if (!renamed && was?.hue === look.hue && was.colour === look.colour && was.logo === look.logo)
    return;
  looks.set(id, { name: look.name, hue: look.hue, colour: look.colour, logo: look.logo });
  // The menus, the tray and the window titles name each company too.
  if (renamed) showMenus();
  tellCompanies();
}

function listen(): void {
  ipcMain.on(CHANNELS.role, (event) => {
    const sender = senderOf(event);
    const framed = event.senderFrame !== event.sender.mainFrame && holderOf(event.sender) !== null;
    const role: PageRole = framed ? "frame" : sender.role;
    const answer: RoleAnswer = {
      role,
      version: app.getVersion(),
      installation:
        sender.role === "app" &&
        companyOf(sender.slot.id)?.local === true &&
        localInstall() !== null,
      pictures:
        (sender.role === "app" && localFiles(sender.slot.id) !== null) ||
        (sender.role === "aside" && localFiles(sender.aside.company) !== null),
      aside:
        sender.role === "aside" ? { kind: sender.aside.kind, onTop: sender.aside.onTop } : null,
      screenKeys,
    };
    event.returnValue = answer;
    // Arrives once the preload has run, which listens for it before the page does.
    if (sender.role === "app") {
      tellCompanies(sender.slot);
      tellUpdate(sender.slot);
    }
  });

  ipcMain.handle(CHANNELS.updateCheck, async (event): Promise<void> => {
    if (senderOf(event).role === "app") await updates.check();
  });

  ipcMain.handle(CHANNELS.updateInstall, (event): boolean => {
    const actor = actorOf(event);
    return actor !== null && installUpdate(actor.slot);
  });

  ipcMain.on(CHANNELS.press, (event) => {
    const press = presses.get(event.sender) ?? new Press();
    press.note(Date.now());
    presses.set(event.sender, press);
  });

  // A document of a company's window opens one for a press in it: a link's address, or null for a
  // script's window, which takes the name answered here. Whatever is not the page is a frame.
  ipcMain.on(CHANNELS.newWindow, (event, raw: unknown) => {
    const holder = holderOf(event.sender);
    const { role } = senderOf(event);
    const by = role === "app" || role === "aside" ? "page" : "frame";
    const url = typeof raw === "string" ? raw : null;
    event.returnValue =
      holder && inView(holder) ? newWindows.announce(event.sender, by, url) : null;
  });

  // The page's company switcher.
  ipcMain.on(CHANNELS.switchCompany, (event, raw: unknown) => {
    const actor = actorOf(event);
    if (actor && typeof raw === "string") switchCompany(actor.slot, raw);
  });

  ipcMain.on(CHANNELS.openCompanyWindow, (event, raw: unknown) => {
    const actor = actorOf(event);
    if (actor && typeof raw === "string") openBeside(actor.slot, raw);
  });

  ipcMain.on(CHANNELS.openAside, (event, raw: unknown) => {
    const actor = anyActorOf(event);
    if (actor) openChatWindow(actor.id, raw);
  });

  // The page may ask for the app's own window about Bots on this computer, and learns nothing of it.
  ipcMain.on(CHANNELS.openComputer, (event) => {
    if (anyActorOf(event)) devices?.open();
  });

  // The page gets the finished picture alone, for a press of the person this process saw itself.
  ipcMain.handle(CHANNELS.showScreen, (event): ScreenAnswer | Promise<ScreenAnswer> =>
    anyActorOf(event) && takePress(event.sender, OPEN_WITHIN_MS) ? screens.take() : CANCELLED,
  );
  ipcMain.handle(CHANNELS.takePicture, (event): Uint8Array | null => {
    const { role } = senderOf(event);
    if (role !== "app" && role !== "aside") return null;
    const picture = pictures.get(event.sender) ?? null;
    pictures.delete(event.sender);
    return picture;
  });

  // The title bar of a small chat window.
  ipcMain.on(CHANNELS.asideOnTop, (event, raw: unknown) => {
    const sender = senderOf(event);
    if (sender.role === "aside" && typeof raw === "boolean") asides.setOnTop(sender.aside, raw);
  });
  ipcMain.on(CHANNELS.asideToMain, (event, raw: unknown) => {
    const sender = senderOf(event);
    const path = typeof raw === "string" ? linkPath(raw) : null;
    if (sender.role !== "aside" || path === null || !anyActorOf(event)) return;
    openIn(sender.aside.company, path);
    asides.close(sender.aside);
  });
  ipcMain.on(CHANNELS.asideClose, (event) => {
    const sender = senderOf(event);
    if (sender.role === "aside") asides.close(sender.aside);
  });

  ipcMain.handle(CHANNELS.lockState, (event): LockState | null =>
    senderOf(event).role === "app" ? lockState() : null,
  );
  // Each change asks the person: a lock Touch ID cannot open again is never set, and whoever finds
  // the app open cannot take the lock off.
  ipcMain.handle(CHANNELS.setLock, async (event, raw: unknown): Promise<LockState | null> => {
    if (!actorOf(event) || (raw !== null && !isLockAfter(raw)) || !lockState()) return lockState();
    try {
      await systemPreferences.promptTouchID(strings.t("lock.change"));
      settings.update({ lockAfter: raw ?? undefined });
    } catch {
      // The person did not go through with it.
    }
    return lockState();
  });

  ipcMain.on(CHANNELS.manageWorkspaces, (event) => {
    const sender = senderOf(event);
    if (sender.role !== "app" || !companyOf(sender.slot.id)?.local) return;
    const state = localInstall();
    if (
      !state ||
      (sender.server !== localAddress(state) && sender.server !== sender.slot.managementOrigin)
    )
      return;
    showWorkspaces(sender.slot, state, "/settings/server#workspaces");
  });

  ipcMain.handle(CHANNELS.openWorkspace, (event, raw: unknown): boolean => {
    const actor = actorOf(event);
    if (!actor) return false;
    const url = workspaceLink(actor.server, raw);
    if (!url) return false;
    const known = companies().find((company) => company.server === url.origin);
    if (known) {
      const slot = slots.get(known.id) ?? openCompany(known, false);
      if (url.hash) loadCompany(slot, url.href);
      present(slot);
    } else {
      const slot = createSlot(randomUUID(), true);
      connectTo(slot, url.origin, url.hash ? url.href : null, null);
    }
    // The page that created it has nothing left to show, so its window goes back to its company.
    if (new URL(event.sender.getURL()).pathname === CREATE_WORKSPACE_PAGE) {
      delete actor.slot.managementOrigin;
      leaveSetup(actor.slot);
    }
    return true;
  });

  ipcMain.on(CHANNELS.moveCompany, (event, id: unknown, to: unknown) => {
    if (!actorOf(event) || typeof id !== "string" || typeof to !== "number") return;
    const before = companies();
    const after = withCompanyAt(before, id, to);
    if (after === before) return;
    settings.update({ companies: [...after] });
    // The Window menu's keys, the tray and every page's switcher follow the order.
    showMenus();
  });

  ipcMain.on(CHANNELS.addCompany, (event) => {
    if (actorOf(event)) addCompany();
  });

  ipcMain.on(CHANNELS.companyLook, (event, raw: unknown) => {
    const sender = senderOf(event);
    if (sender.role !== "app" || !isCompanyLook(raw)) return;
    setLook(sender.slot.id, raw);
  });

  ipcMain.on(CHANNELS.attention, (event, raw: unknown) => {
    const sender = senderOf(event);
    if (sender.role !== "app") return;
    if (raw === null) return clearAttention(sender.slot);
    const parsed = attentionSchema.safeParse(raw);
    if (!parsed.success) return;
    sender.slot.attention = parsed.data;
    // The page speaks for the company again.
    if (!sender.slot.resting) stopFollowing(sender.slot.id);
    showAttention();
  });

  ipcMain.on(CHANNELS.rest, (event, raw: unknown) => {
    const sender = senderOf(event);
    const parsed = restSchema.safeParse(raw);
    if (sender.role === "aside") sender.aside.busy = !parsed.success || parsed.data.busy;
    if (sender.role !== "app") return;
    const { slot } = sender;
    slot.rest = parsed.success ? parsed.data : null;
    if (slot.hiddenAt !== null) keepFollow(slot);
    if (!slot.shown) void restIfIdle(slot);
  });

  ipcMain.on(CHANNELS.notify, (event, raw: unknown) => {
    const sender = senderOf(event);
    if (sender.role !== "app") return;
    const parsed = noteSchema.safeParse(raw);
    if (parsed.success) showNote(sender.slot.id, sender.server, parsed.data);
  });

  ipcMain.on(CHANNELS.ring, (event, raw: unknown) => {
    const sender = senderOf(event);
    if (sender.role !== "app") return;
    const parsed = ringSchema.safeParse(raw);
    if (parsed.success) showRing(sender.slot.id, sender.server, parsed.data);
  });

  ipcMain.on(CHANNELS.language, (event, raw: unknown) => {
    const sender = senderOf(event);
    if (sender.role !== "app" || !isLanguage(raw)) return;
    sender.slot.language = raw;
    spellIn(event.sender.session, raw);
    if (frontCompany(settings.read())?.id === sender.slot.id) speak(raw);
  });

  // A page of the sender's Novogent in the person's browser, such as the desktop sign-in's
  // approval page, where passkeys work; never another site.
  ipcMain.on(CHANNELS.openInBrowser, (event, raw: unknown) => {
    const actor = anyActorOf(event);
    if (!actor || typeof raw !== "string") return;
    const path = appPath(raw);
    if (path !== null) void shell.openExternal(new URL(path, actor.server).toString());
  });

  // Windows and Linux show no menu bar: the page's menu button opens the application menu under it.
  ipcMain.on(CHANNELS.menu, (event, raw: unknown) => {
    const actor = anyActorOf(event);
    const at = menuPointSchema.safeParse(raw);
    if (!actor || !at.success) return;
    Menu.getApplicationMenu()?.popup({
      window: actor.window,
      x: Math.round(at.data.x),
      y: Math.round(at.data.y),
    });
  });

  ipcMain.on(CHANNELS.theme, (event, raw: unknown) => {
    const sender = senderOf(event);
    if (sender.role !== "app" || (raw !== "light" && raw !== "dark")) return;
    sender.slot.dark = raw === "dark";
  });

  ipcMain.handle(CHANNELS.openFile, async (event, raw: unknown): Promise<OpenFileResult> => {
    const actor = anyActorOf(event);
    if (!actor) return { ok: false, problem: "failed" };
    const { window } = actor;
    return openFile(raw, {
      platform: process.platform,
      env: process.env,
      server: actor.server,
      workspace: localFiles(actor.id)?.workspace,
      temp: app.getPath("temp"),
      language: strings.language,
      t: strings.t,
      fetch: (url, init) => window.webContents.session.fetch(url, init),
      window,
      shell,
      dialog,
      menu: Menu,
    });
  });

  ipcMain.handle(CHANNELS.setupState, (event): SetupState | null => {
    const sender = senderOf(event);
    if (sender.role !== "setup") return null;
    const { slot } = sender;
    const own = serverOf(slot);
    const front = frontCompany(settings.read());
    const host =
      own !== null ? hostOf(own) : slot.setup.mode === "add" && front ? labelOf(front) : null;
    const local = localInstall();
    const others = companies().filter(({ id }) => id !== slot.id);
    const names = companyLabels(others, ({ id }) => looks.get(id)?.name);
    return {
      language: strings.language,
      mode: slot.setup.mode,
      host,
      prefill: slot.setup.prefill,
      openAtLogin: slot.setup.mode === "first" && loginItem ? true : null,
      flow: slot.setup.flow,
      installedHere: local !== null,
      createHere: slot.setup.mode === "add" && local !== null && localCompany() !== null,
      localHere:
        local !== null &&
        (companyOf(slot.id)?.local === true || (own !== null && own === localAddress(local))),
      workspaces: others.map((company, index) => {
        const look = looks.get(company.id);
        return {
          id: company.id,
          name: names[index] ?? "",
          hue: look?.hue ?? null,
          colour: look?.colour ?? null,
          logo: look?.logo ?? null,
        };
      }),
      strings: strings.setupStrings(),
    };
  });

  ipcMain.handle(
    CHANNELS.setupConnect,
    async (event, raw: unknown, startup: unknown): Promise<ConnectResult> => {
      const typed = typeof raw === "string" ? raw : "";
      const sender = senderOf(event);
      if (sender.role !== "setup") return { ok: false, problem: "invalid", host: "" };
      const { slot } = sender;
      const parsed = parseServerAddress(typed);
      if (!parsed.ok) return { ok: false, problem: parsed.problem, host: typed.trim() };
      const firstHost = parsed.candidates[0] ? hostOf(parsed.candidates[0]) : typed.trim();
      const probed = await probeServer(parsed.candidates, (url, init) => net.fetch(url, init));
      if (!probed.ok) return { ok: false, problem: probed.problem, host: firstHost };
      return connectTo(slot, probed.origin, null, startup);
    },
  );

  ipcMain.handle(CHANNELS.setupOpenLocal, async (event, startup: unknown) => {
    const sender = senderOf(event);
    if (sender.role !== "setup") return { ok: false, problem: "invalid", host: "" };
    return openLocal(sender.slot, typeof startup === "boolean" ? startup : null);
  });

  // The installer page: the flow runs here and only this window's page may answer it.
  ipcMain.handle(CHANNELS.installStart, (event, flow: unknown): boolean => {
    const sender = senderOf(event);
    if (sender.role !== "setup" || !isInstallFlow(flow)) return false;
    void startInstall(sender.slot, flow);
    return true;
  });
  ipcMain.handle(CHANNELS.installAnswer, (event, answer: unknown): AnswerResult => {
    const sender = senderOf(event);
    const install = sender.role === "setup" ? installs.get(sender.slot.id) : undefined;
    return install ? install.answer(answer) : { ok: false, problem: "" };
  });
  ipcMain.on(CHANNELS.installCancel, (event) => {
    const sender = senderOf(event);
    if (sender.role === "setup") installs.get(sender.slot.id)?.cancel();
  });
  ipcMain.handle(
    CHANNELS.installPickFolder,
    async (event, initial: unknown): Promise<string | null> => {
      const sender = senderOf(event);
      if (sender.role !== "setup") return null;
      const picked = await dialog.showOpenDialog(sender.slot.window, {
        // Hermes keeps its home in a hidden folder (`.hermes`).
        properties: ["openDirectory", "createDirectory", "showHiddenFiles"],
        ...(typeof initial === "string" && initial ? { defaultPath: initial } : {}),
      });
      return picked.canceled ? null : (picked.filePaths[0] ?? null);
    },
  );
  // A link a program printed, such as Cloudflare's sign-in, opens in the person's browser.
  ipcMain.on(CHANNELS.installLink, (event, raw: unknown) => {
    if (senderOf(event).role !== "setup" || typeof raw !== "string") return;
    const url = URL.canParse(raw) ? new URL(raw) : null;
    if (url && (url.protocol === "https:" || url.protocol === "http:"))
      void shell.openExternal(url.href);
  });

  // The settings page's "Open when this computer starts".
  ipcMain.handle(CHANNELS.openAtLogin, (event): LoginItemState | null =>
    senderOf(event).role === "app" ? (loginItem?.state() ?? null) : null,
  );
  ipcMain.handle(CHANNELS.setOpenAtLogin, (event, raw: unknown): LoginItemState | null =>
    actorOf(event) && typeof raw === "boolean" ? (loginItem?.set(raw) ?? null) : null,
  );

  ipcMain.handle(CHANNELS.setupCheck, async (event): Promise<boolean> => {
    const sender = senderOf(event);
    if (sender.role !== "setup") return false;
    const { slot } = sender;
    const server = serverOf(slot);
    if (server === null || slot.setup.mode !== "offline") return false;
    const probed = await probeServer([server], (url, init) => net.fetch(url, init));
    if (!probed.ok || !live(slot) || pageOriginOf(slot.window.webContents) !== SETUP_ORIGIN)
      return false;
    leaveSetup(slot);
    return true;
  });

  ipcMain.on(CHANNELS.setupCreateWorkspace, (event) => {
    const sender = senderOf(event);
    const state = localInstall();
    const company = localCompany();
    if (sender.role !== "setup" || companyOf(sender.slot.id) || !state || !company) return;
    leaveSetup(sender.slot);
    const open = slots.get(company.id);
    const slot = open && live(open) ? open : openCompany(company, false);
    showWorkspaces(slot, state, CREATE_WORKSPACE_PAGE);
    present(slot);
  });
  ipcMain.on(CHANNELS.setupBack, (event) => {
    const sender = senderOf(event);
    if (sender.role === "setup") leaveSetup(sender.slot);
  });
  ipcMain.on(CHANNELS.setupSwitch, (event, raw: unknown) => {
    const sender = senderOf(event);
    if (sender.role === "setup" && typeof raw === "string") leaveSetupFor(sender.slot, raw);
  });
}

function showMenus(): void {
  const front = frontCompany(settings.read());
  devices = followDevices(companies(), {
    session: (id) => session.fromPartition(partitionOf(id)),
    pageOf: anyActorOf,
    windowOf: (contents) => {
      const holder = holderOf(contents);
      return holder && inView(holder) && !lock.locked ? holder.window : null;
    },
    strings: () => strings,
    directory: __dirname,
    look: () => ({
      backgroundColor: windowBackground(nativeTheme.shouldUseDarkColors),
      ...(isMac ? {} : { icon: windowIcon() }),
    }),
    changed: showAttention,
    novogentHomes: [localHome(true), localHome(false)],
  });
  menuUpdate = menuUpdateOf(updates.read());
  Menu.setApplicationMenu(
    Menu.buildFromTemplate(
      menuTemplate({
        platform: process.platform,
        t: strings.t,
        dev: !app.isPackaged,
        companies: companies().map((company) => ({
          id: company.id,
          label: labelOf(company),
          front: company.id === front?.id,
        })),
        quickChatAccelerator: QUICK_CHAT,
        showScreenAccelerator: SHOW_SCREEN,
        actions: {
          openHome: behindLock(() => openPath(frontSlot(), "/")),
          openSettings: behindLock(() => openPath(frontSlot(), "/settings")),
          quickChat: behindLock(quickChat),
          showScreen: behindLock(showScreen),
          addCompany: behindLock(() => addCompany()),
          changeServer: behindLock(() => {
            const slot = frontSlot();
            if (serverOf(slot) !== null) showSetup(slot, "change");
          }),
          removeCompany: behindLock(() => {
            const current = frontCompany(settings.read());
            if (current) removeCompany(current.id);
          }),
          openCompany: behindLock((id: string) => {
            const company = companyOf(id);
            if (company) present(slots.get(id) ?? openCompany(company, false));
          }),
          about: () => void showAbout(),
          updates: behindLock(askForUpdates),
          runOnComputer: behindLock(runOnComputer),
        },
        installedHere: localInstall() !== null,
        update: menuUpdate,
      }),
    ),
  );
  retitle();
  showAttention();
}

function trayImage(count: number, working: boolean): NativeImage {
  if (isMac) {
    const template = image((size) => templateIcon(size, count, working), MENU_BAR_SIZE);
    template.setTemplateImage(true);
    return template;
  }
  return image((size) => trayIcon(size, count, working), isWindows ? 16 : 32);
}

/** Every company in the app with what its page last reported waits there. */
const trayCompanies = (): TrayCompany[] =>
  companies().map((company) => ({
    id: company.id,
    label: labelOf(company),
    attention: attentionOf(company.id),
  }));

const trayActions = (): TrayActions => ({
  openBot: (companyId, botId, topic) => {
    const server = companyOf(companyId)?.server;
    if (server) openFromAttention(companyId, server, botChatPath(botId, topic));
  },
  open: (companyId) => {
    if (!companyId) return present(frontSlot());
    const company = companyOf(companyId);
    if (company) present(slots.get(companyId) ?? openCompany(company, false));
  },
  quickChat,
  computer: devices?.any ? () => devices?.open() : null,
  stopWork: () => devices?.stopEverything(),
  unlock: behindLock(() => present(frontSlot())),
  quit: () => app.quit(),
});

function trayMenu(): Menu {
  const list = trayCompanies();
  const actions = trayActions();
  return Menu.buildFromTemplate(
    trayTemplate({
      companies: list,
      front: frontCompany(settings.read())?.id ?? null,
      t: strings.t,
      quickChatAccelerator: QUICK_CHAT,
      locked: lock.locked,
      working: devices?.working ?? 0,
      actions: {
        ...actions,
        openBot: (companyId, botId, topic) => {
          const listed = list.find((company) => company.id === companyId);
          if (listed?.attention === attentionOf(companyId))
            actions.openBot(companyId, botId, topic);
        },
      },
    }),
  );
}

const trayPictures = new TrayPictures(
  (id, path) => {
    const server = companyOf(id)?.server;
    return server ? session.fromPartition(partitionOf(id)).fetch(new URL(path, server).href) : null;
  },
  () => trayPanel?.tell(),
);

const createTrayPanel = (icon: Tray): TrayPanel =>
  new TrayPanel({
    directory: __dirname,
    background: () => windowBackground(nativeTheme.shouldUseDarkColors),
    icon: () => icon.getBounds(),
    restAfter: REST_AFTER_MS,
    state: () =>
      trayPanelState({
        companies: companies().map((company) => {
          const look = looks.get(company.id);
          const host = hostOf(company.server);
          const name = pageText(look?.name ?? "").trim() || host;
          return {
            id: company.id,
            label: labelOf(company),
            attention: attentionOf(company.id),
            name,
            // A page picks its name freely, so among several the host always stands beside it.
            host: name !== host && companies().length > 1 ? host : null,
            hue: look?.hue ?? null,
            colour: look?.colour ?? null,
            logo: look?.logo ?? null,
          };
        }),
        front: frontCompany(settings.read())?.id ?? null,
        strings,
        quickChatAccelerator: QUICK_CHAT,
        locked: lock.locked,
        working: devices?.working ?? 0,
        computer: devices?.any === true,
        picture: (id, image) => trayPictures.of(id, image),
      }),
    press: (press) => {
      const actions = trayActions();
      if (press.kind === "stop-work") return actions.stopWork();
      if (press.kind === "quit") return actions.quit();
      if (press.kind === "unlock") return actions.unlock();
      if (lock.locked) return;
      if (press.kind === "open") return actions.open(press.workspace);
      if (press.kind === "quick-chat") return actions.quickChat();
      if (press.kind === "computer") return actions.computer?.();
      if (press.kind !== "bot") return;
      const { waiting, unread } = attentionOf(press.workspace);
      const item = [...waiting, ...unread].find(({ id }) => id === press.bot);
      if (item) actions.openBot(press.workspace, item.id, item.topic);
      else actions.open(press.workspace);
    },
  });

function showAttention(): void {
  const list = trayCompanies();
  const count = trayCount(list);
  if (tray && !tray.isDestroyed()) {
    const working = devices?.working ?? 0;
    if (count !== trayShows || working > 0 !== trayWorks)
      tray.setImage(trayImage(count, working > 0));
    trayShows = count;
    trayWorks = working > 0;
    tray.setToolTip(trayTooltip(list, strings.t, APP_NAME, working));
    // A menu of its own would open on a Mac's click in place of the panel.
    if (trayPanel) trayPanel.tell();
    else tray.setContextMenu(trayMenu());
  }
  tellCompanies();
  if (isWindows) {
    const overlay = count > 0 ? image((size) => badgeIcon(size, count), 16) : null;
    const label = count > 0 ? strings.t("tray.count", { count }) : "";
    for (const slot of slots.values()) if (live(slot)) slot.window.setOverlayIcon(overlay, label);
  } else {
    app.setBadgeCount(count);
  }
}

/**
 * Tells company pages, or only `to`, every company in the app and what waits in each, for the
 * page's switcher; a page each company shows on its own server only.
 */
function tellCompanies(to?: Slot): void {
  const all = companies();
  const labels = companyLabels(all, ({ id }) => looks.get(id)?.name);
  const list = all.map((company, index) => {
    const look = looks.get(company.id);
    return {
      id: company.id,
      label: labels[index] ?? "",
      hue: look?.hue ?? null,
      colour: look?.colour ?? null,
      logo: look?.logo ?? null,
      waiting: attentionCount(attentionOf(company.id)),
    };
  });
  for (const slot of to ? [to] : slots.values()) {
    if (!live(slot)) continue;
    const server = serverOf(slot);
    if (!to && (server === null || pageOriginOf(slot.window.webContents) !== server)) continue;
    const choices: CompanyChoice[] = list.map((company) => ({
      ...company,
      current: company.id === slot.id,
    }));
    slot.window.webContents.send(CHANNELS.companies, choices);
  }
}

function createTray(): void {
  tray = new Tray(trayImage(0, false));
  trayShows = 0;
  if (isMac) {
    const icon = tray;
    trayPanel = createTrayPanel(icon);
    icon.setIgnoreDoubleClickEvents(true);
    icon.on("click", () => trayPanel?.toggle());
    icon.on("right-click", () => {
      trayPanel?.close();
      icon.popUpContextMenu(trayMenu());
    });
    return;
  }
  tray.on(
    "click",
    behindLock(() => present(frontSlot())),
  );
}

function handleLink(raw: string): void {
  if (!ready) {
    pendingLink = raw;
    return;
  }
  if (lock.locked) return lock.pass(() => handleLink(raw));
  const link = parseDeepLink(raw);
  if (!link) return;
  if (link.kind === "connect") {
    addCompany(link.address);
    return;
  }
  const company = linkCompany(companies(), link.server);
  if (!company) {
    if (!companies().length) addCompany();
    return;
  }
  openIn(company.id, link.path);
}

async function start(): Promise<void> {
  const userData = app.getPath("userData");
  settings = settingsStore(join(userData, "desktop.json"), (message) => console.warn(message));
  loginItem = systemLoginItem(app, APP_ID);
  loginItem?.refresh();
  // A reinstall from a terminal may have moved this computer's Novogent while the app was closed.
  followLocalInstall();
  const stored = settings.read();
  removeStrayPartitions(
    userData,
    stored.companies.map((company) => company.id),
  );
  strings = await createStrings(startLanguage(stored.language, app.getPreferredSystemLanguages()));
  setupDirectory = join(__dirname, "setup");
  updates = new AppUpdates(selfUpdater(), {
    version: app.getVersion(),
    installed: () => localInstall() !== null,
    local: () => pendingUpdate(localHome(app.isPackaged), bundledPackage()),
    changed: (status) => {
      tellUpdate();
      if (menuUpdateOf(status) !== menuUpdate) showMenus();
    },
  });
  // Nothing of a company opens in the default session; it gets the same refusals all the same.
  prepareSession(session.defaultSession, null);
  listen();
  void removeOldCopies(copiesRoot(app.getPath("temp")));
  lock.lock();
  createTray();
  showMenus();
  if (!globalShortcut.register(QUICK_CHAT, behindLock(quickChat))) {
    console.warn(`Novogent: ${QUICK_CHAT} is taken; quick chat stays in the menus.`);
  }
  if (globalShortcut.register(SHOW_SCREEN, behindLock(showScreen))) screenKeys = SHOW_SCREEN;
  else console.warn(`Novogent: ${SHOW_SCREEN} is taken; the button and the menu show the screen.`);
  // The company in front opens and shows. The others are followed without a page, so the tray count
  // and the notes of every company arrive from the start; one whose page never said what that needs
  // loads hidden until it has.
  const front = frontCompany(stored);
  if (front) openCompany(front, true);
  for (const company of stored.companies) {
    if (company.id === front?.id) continue;
    if (company.follow) followCompany(company);
    else openCompany(company, false);
  }
  ready = true;
  setInterval(
    () => {
      for (const slot of slots.values()) void restIfIdle(slot);
      asides.rest(REST_AFTER_MS);
    },
    Math.min(REST_AFTER_MS, 30_000),
  );
  // Connections usually die in sleep without an error; the pages start their live streams over.
  powerMonitor.on("resume", () => {
    const wake: Wake = { reason: "resumed" };
    for (const slot of slots.values())
      if (live(slot)) slot.window.webContents.send(CHANNELS.wake, wake);
    for (const aside of asides.list()) aside.window.webContents.send(CHANNELS.wake, wake);
    for (const follower of followers.values()) follower.wake();
  });
  powerMonitor.on("lock-screen", () => lock.lock());
  powerMonitor.on("suspend", () => lock.lock());
  setInterval(() => lock.tick(powerMonitor.getSystemIdleTime()), IDLE_CHECK_MS);

  const link = pendingLink ?? linkInArguments(process.argv);
  pendingLink = null;
  if (link) handleLink(link);
  else if (!front) addCompany();
  // The app restarted into the update the person asked for: this computer's Novogent follows it.
  if (stored.updateLocal) {
    settings.update({ updateLocal: undefined });
    if (updates.read().local) runOnComputer("update");
  }
  updates.start();
  if (lock.locked) void lock.unlock();
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  if (isWindows) app.setAppUserModelId(APP_ID);
  // Linux registers the scheme through the installed .desktop file; a development run never does.
  if (app.isPackaged && process.platform !== "linux") app.setAsDefaultProtocolClient(SCHEME);
  app.setAboutPanelOptions({ applicationName: APP_NAME, applicationVersion: app.getVersion() });

  app.on("web-contents-created", (_event, contents) => guardContents(contents));
  showContextMenus({ app, Menu, clipboard }, () => strings.t);
  app.on("open-url", (event, url) => {
    event.preventDefault();
    handleLink(url);
  });
  app.on("second-instance", (_event, argv) => {
    const link = linkInArguments(argv);
    if (link) handleLink(link);
    else if (ready) lock.pass(() => present(frontSlot()));
  });
  app.on("did-become-active", () => {
    for (const slot of slots.values())
      if (live(slot) && slot.window.isVisible()) tellWhenBack(slot);
  });
  app.on("activate", () => {
    if (ready) lock.pass(() => present(frontSlot()));
  });
  app.on("child-process-gone", (_event, details) => {
    if (!quitting) graphics.processGone(details);
  });
  // Whatever shows a window while the app is locked (the Dock's minimized ones, a load), it goes.
  app.on("browser-window-created", (_event, window) => {
    window.once("ready-to-show", () => graphics.windowDrawn());
    const keep = () => lock.locked && cover(window);
    window.on("show", keep);
    window.on("restore", keep);
  });
  app.on("before-quit", () => {
    quitting = true;
    for (const slot of slots.values()) if (live(slot)) keepFollow(slot);
    for (const install of installs.values()) install.cancel();
  });
  app.on("window-all-closed", () => {
    if (!isMac) app.quit();
  });
  app.on("will-quit", () => globalShortcut.unregisterAll());

  void app.whenReady().then(start);
}
