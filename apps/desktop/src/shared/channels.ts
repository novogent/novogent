/**
 * The IPC channels between the preload and the main process. The preload asks `role` once per
 * page, synchronously, and exposes only the API that answer names; the main process checks the
 * sender of every other message again, so a page never gains more by calling a channel directly.
 */
export const CHANNELS = {
  role: "novogent:role",
  attention: "novogent:attention",
  notify: "novogent:notify",
  rest: "novogent:rest",
  language: "novogent:language",
  theme: "novogent:theme",
  open: "novogent:open",
  answer: "novogent:answer",
  /** A Bot's ringing call from the page, or null; and back, Decline pressed on its note. */
  ring: "novogent:ring",
  decline: "novogent:decline",
  /** "I didn't ask for this call" pressed on the note a Bot's call left. */
  notAsked: "novogent:not-asked",
  wake: "novogent:wake",
  /** Each press of the person in a document of the window, a frame's included. */
  press: "novogent:press",
  /** Synchronous, once before each window a document opens for a press (`main/new-windows.ts`). */
  newWindow: "novogent:new-window",
  openInBrowser: "novogent:open-in-browser",
  menu: "novogent:menu",
  openFile: "novogent:open-file",
  companies: "novogent:companies",
  companyLook: "novogent:company-look",
  switchCompany: "novogent:switch-company",
  openCompanyWindow: "novogent:open-company-window",
  moveCompany: "novogent:move-company",
  addCompany: "novogent:add-company",
  /** A chat in a small window of its own, and what that window's title bar does. */
  openAside: "novogent:open-aside",
  asideOnTop: "novogent:aside-on-top",
  asideToMain: "novogent:aside-to-main",
  asideClose: "novogent:aside-close",
  lockState: "novogent:lock-state",
  setLock: "novogent:set-lock",
  openWorkspace: "novogent:open-workspace",
  manageWorkspaces: "novogent:manage-workspaces",
  openAtLogin: "novogent:open-at-login",
  setOpenAtLogin: "novogent:set-open-at-login",
  setupState: "novogent:setup-state",
  setupConnect: "novogent:setup-connect",
  setupBack: "novogent:setup-back",
  setupSwitch: "novogent:setup-switch",
  setupCreateWorkspace: "novogent:setup-create-workspace",
  setupCheck: "novogent:setup-check",
  setupOpenLocal: "novogent:setup-open-local",
  installStart: "novogent:install-start",
  installEvent: "novogent:install-event",
  installAnswer: "novogent:install-answer",
  installCancel: "novogent:install-cancel",
  installPickFolder: "novogent:install-pick-folder",
  installLink: "novogent:install-link",
  update: "novogent:update",
  updateCheck: "novogent:update-check",
  updateInstall: "novogent:update-install",
  /** Asks for the mark of one message to one Bot and conversation (`main/device/index.ts`). */
  deviceMark: "novogent:device-mark",
  /** Asks for the app's own window about Bots on this computer, whose answers no page can read. */
  openComputer: "novogent:open-computer",
  /** "Show the screen" from the page's button; the shell answers with the finished picture. */
  showScreen: "novogent:show-screen",
  /** A picture the system shortcut took waits for this page, which asks for it with the second. */
  picture: "novogent:picture",
  takePicture: "novogent:take-picture",
} as const;

/**
 * `app`: the company's Novogent in the main window; `aside`: the same in a small chat window, whose
 * page reports nothing for the company; `setup`: the local address page; `frame`: a frame inside any
 * of them, which gets no API; else nothing.
 */
export type PageRole = "app" | "aside" | "setup" | "frame" | "none";

/** The small chat window a page is in: the one quick chat opens and puts away, or one of a chat. */
export interface AsideWindow {
  kind: "quick" | "chat";
  onTop: boolean;
}

/** The lock as the settings show it; `after` is null while it is off. */
export interface LockState {
  after: LockAfter | null;
}

/** Minutes without a key or the pointer after which the app locks; 0 locks with the screen only. */
export const LOCK_AFTER = [0, 5, 15, 60] as const;
export type LockAfter = (typeof LOCK_AFTER)[number];

export const isLockAfter = (value: unknown): value is LockAfter =>
  (LOCK_AFTER as readonly unknown[]).includes(value);

export interface RoleAnswer {
  role: PageRole;
  version: string;
  /** The app page shows this computer's Novogent, so a picture its chat names can be read here. */
  pictures: boolean;
  installation: boolean;
  aside: AsideWindow | null;
  /** The system shortcut that shows the screen, or null while another program holds its keys. */
  screenKeys: string | null;
}

/** Why "Show the screen" gave no picture; the shell has told the person when it was `cancelled`. */
type ScreenProblem = "cancelled" | "gone" | "failed";
export type ScreenAnswer = { ok: true; png: Uint8Array } | { ok: false; problem: ScreenProblem };

/**
 * The scheme on which the shell shows a picture from this computer to the page of this computer's
 * Novogent: the page draws it but cannot read its bytes (no fetch, no CORS), so it can show what a
 * Bot's step names on this computer without the page holding the file.
 */
export const PICTURE_SCHEME = "novogent-picture";

/** The address of the picture at `path` on this computer, for an `<img>` of the app page. */
export const pictureAddress = (path: string): string =>
  `${PICTURE_SCHEME}://picture/?path=${encodeURIComponent(path)}`;

/** What the app page is asked to open: a path of the web app, and whether to put the cursor in the composer. */
export interface OpenRequest {
  path: string;
  focus: boolean;
  /** A tray or notification target may only reach the existing signed-in page. */
  activeOnly?: boolean;
}

/** A notification button the person pressed: the page answers the decision with that option. */
export interface AnswerRequest {
  decision: string;
  choice: string;
}

/**
 * Tells the app page it is likely to have missed something: its window came back after `awayMs`
 * hidden or minimized, or the computer woke from sleep. Some desktops never tell a page that its
 * window was hidden, so the page cannot learn this itself.
 */
export type Wake = { reason: "shown"; awayMs: number } | { reason: "resumed" };

/** Why a file of the working folder did not open on this computer. */
export type OpenFileProblem = "unsafe" | "download" | "no-app" | "cancelled" | "failed";

/**
 * How `openFile` ended: the real file was used (`in-place`, the server runs on this computer) or
 * a read-only copy read from the server (`copy`).
 */
export type OpenFileResult =
  | { ok: true; where: "in-place" | "copy" }
  | { ok: false; problem: OpenFileProblem };

/**
 * How a company is named and looks as its page reports it: the name its owner gave it or null, a
 * palette hue, a `#rrggbb` of its own that replaces it, and its logo as a picture data URL, or null.
 */
export interface CompanyLook {
  name: string | null;
  hue: number;
  colour: string | null;
  logo: string | null;
}

/**
 * A company in the app, as the shell tells each company's page for its switcher: how the app names
 * it, its colour and logo as its page last reported, how many of its Bots wait for the person, and
 * whether it is this page's own company.
 */
export interface CompanyChoice {
  id: string;
  label: string;
  hue: number | null;
  colour: string | null;
  logo: string | null;
  waiting: number;
  current: boolean;
}

/**
 * Where the app's own update stands: `checking` the channel, `downloading` the version it found,
 * `ready` to install it with the person's click, `failed` at the last check, else `idle`.
 */
export type UpdatePhase = "idle" | "checking" | "downloading" | "ready" | "failed";

/**
 * What the app tells every company's page about updates, once the page loads and on each change.
 * `local` is this computer's Novogent when it runs an older build than the one the app carries, as
 * after the app updated and before the installation followed; the page offers the update when the
 * app's own is `ready` or `local` is set.
 */
export interface UpdateStatus {
  /** The app's own version. */
  version: string;
  /** Whether this copy updates itself: a packaged app of a kind the channel serves. */
  supported: boolean;
  phase: UpdatePhase;
  /** The version found, downloading or ready. */
  next: string | null;
  /** How much of `next` has downloaded, 0 to 100. */
  percent: number | null;
  /** When the last check ended, in milliseconds since the epoch. */
  checkedAt: number | null;
  /** Whether a Novogent is installed on this computer, which an update of the app updates next. */
  installed: boolean;
  local: { from: string; to: string } | null;
}

const ROLES: ReadonlySet<unknown> = new Set(["app", "aside", "setup", "frame", "none"]);
const PHASES: ReadonlySet<unknown> = new Set([
  "idle",
  "checking",
  "downloading",
  "ready",
  "failed",
]);

const textOrNull = (value: unknown) => value === null || typeof value === "string";
const numberOrNull = (value: unknown) => value === null || typeof value === "number";

export function isUpdateStatus(value: unknown): value is UpdateStatus {
  if (typeof value !== "object" || value === null) return false;
  const status = value as Record<string, unknown>;
  const local = status.local as Record<string, unknown> | null;
  return (
    typeof status.version === "string" &&
    typeof status.supported === "boolean" &&
    PHASES.has(status.phase) &&
    textOrNull(status.next) &&
    numberOrNull(status.percent) &&
    numberOrNull(status.checkedAt) &&
    typeof status.installed === "boolean" &&
    (local === null ||
      (typeof local === "object" && typeof local.from === "string" && typeof local.to === "string"))
  );
}

export function isRoleAnswer(value: unknown): value is RoleAnswer {
  return (
    typeof value === "object" &&
    value !== null &&
    "role" in value &&
    ROLES.has(value.role) &&
    "version" in value &&
    typeof value.version === "string" &&
    "pictures" in value &&
    typeof value.pictures === "boolean" &&
    "installation" in value &&
    typeof value.installation === "boolean" &&
    "aside" in value &&
    typeof value.aside === "object" &&
    "screenKeys" in value &&
    textOrNull(value.screenKeys)
  );
}

export function isOpenRequest(value: unknown): value is OpenRequest {
  return (
    typeof value === "object" &&
    value !== null &&
    "path" in value &&
    typeof value.path === "string" &&
    "focus" in value &&
    typeof value.focus === "boolean" &&
    (!("activeOnly" in value) || typeof value.activeOnly === "boolean")
  );
}

export function isAnswerRequest(value: unknown): value is AnswerRequest {
  return (
    typeof value === "object" &&
    value !== null &&
    "decision" in value &&
    typeof value.decision === "string" &&
    "choice" in value &&
    typeof value.choice === "string"
  );
}

export function isCompanyList(value: unknown): value is CompanyChoice[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item: unknown) =>
        typeof item === "object" &&
        item !== null &&
        "id" in item &&
        typeof item.id === "string" &&
        "label" in item &&
        typeof item.label === "string" &&
        "hue" in item &&
        (item.hue === null || typeof item.hue === "number") &&
        "colour" in item &&
        (item.colour === null || typeof item.colour === "string") &&
        "logo" in item &&
        (item.logo === null || typeof item.logo === "string") &&
        "waiting" in item &&
        typeof item.waiting === "number" &&
        "current" in item &&
        typeof item.current === "boolean",
    )
  );
}

export function isWake(value: unknown): value is Wake {
  if (typeof value !== "object" || value === null || !("reason" in value)) return false;
  if (value.reason === "resumed") return true;
  return value.reason === "shown" && "awayMs" in value && typeof value.awayMs === "number";
}
