/**
 * The page's side of the desktop app (apps/desktop). There the preload exposes
 * `window.novogentDesktop` (apps/desktop/src/preload/index.ts, which validates nothing: the shell's
 * main process checks every message); in a browser it is absent and nothing here runs.
 *
 * The shell shows on its tray and Dock or taskbar badge what the roster says waits for the
 * person, shows a native note when a Bot starts waiting or replies while the window is not in
 * front, follows the person's language and theme for its menus and window, and asks the page to
 * open a page (a note, a tray item, a `novogent://` link or the quick-chat shortcut). It reports
 * its own update, which the rail, the phone home and Settings offer to install.
 *
 * The desktop app never signs up for Web Push, so its notes follow the person's notification
 * choices here: a Bot turned off sends none, hidden text keeps replies and questions out of notes
 * and the tray, and quiet hours show notes without sound.
 */
import {
  BudgetNews,
  DecisionNews,
  desktopAttention,
  desktopCallNote,
  desktopRing,
  followLive,
  RosterNews,
  UNREAD_CHOICES,
  type CallTranslate,
  type DesktopAttention,
  type DesktopNote,
  type DesktopRing,
  type NoteChoices,
  type NoteTranslate,
  type RosterState,
} from "@novogent/core";
import type { RingingCall } from "@novogent/api/schemas/calls";
import type { SentFrom } from "@novogent/api/schemas/devices";
import { useTranslation } from "@novogent/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";

import { refreshDecisionLists } from "@novogent/core/queries";
import { useRosterWords } from "@/components/roster/words";
import { usePageHeld } from "@/lib/page-hold";
import { sessionQuery } from "@/lib/session";
import { useBotNames } from "@/lib/use-bot-names";
import { client, orpc } from "@/utils/orpc";

/**
 * A working-folder file to open on this computer, as the server listed it. `serverPath` is its
 * path on the server's disk: the shell uses that file itself when the server runs here, and
 * otherwise reads a read-only copy through the session.
 */
export interface OpenFileRequest {
  path: string;
  size: number;
  at: number | null;
  serverPath: string | null;
  /** In its own app, shown in the file manager, or with a program the person picks. */
  how: "open" | "reveal" | "choose";
}

/** How opening ended; `unsafe` is a file the system would run, which the shell does not open. */
export type OpenFileResult =
  | { ok: true; where: "in-place" | "copy" }
  | { ok: false; problem: "unsafe" | "download" | "no-app" | "cancelled" | "failed" };

/**
 * A company the desktop app holds, for the company switcher: how the app names it (its address),
 * its colour as its page reported it, how many of its Bots need the person, and whether this page
 * shows it.
 */
export interface DesktopCompany {
  id: string;
  label: string;
  hue: number | null;
  colour: string | null;
  /** The company's logo as a picture data URL, once its page reported one. */
  logo: string | null;
  waiting: number;
  current: boolean;
}

/**
 * Whether Novogent opens when the person signs in to this computer, as the system holds it.
 * `approval`: macOS keeps Novogent as a login item and waits for the person to allow it.
 */
export type OpenAtLogin = "on" | "off" | "approval";

/**
 * The desktop app's own update, as its channel reports it: `checking` the channel, `downloading`
 * `next`, `ready` to install it, `failed` at the last check, else `idle`.
 */
export type UpdatePhase = "idle" | "checking" | "downloading" | "ready" | "failed";

/** Minutes without a key or the pointer after which the desktop app locks; 0 is with the screen only. */
export const LOCK_AFTER = [0, 5, 15, 60] as const;
export type LockAfter = (typeof LOCK_AFTER)[number];
/** `after` is null while the app does not lock. */
export interface LockState {
  after: LockAfter | null;
}

/**
 * What the desktop app tells the page about updates. `local` is set while this computer's Novogent
 * runs an older build than the app carries; the page offers an update when `phase` is `ready` or
 * `local` is set.
 */
export interface UpdateStatus {
  /** The app's own version. */
  version: string;
  /** Whether this copy updates itself; a development run does not. */
  supported: boolean;
  phase: UpdatePhase;
  /** The version found, downloading or ready. */
  next: string | null;
  /** How much of `next` has downloaded, 0 to 100. */
  percent: number | null;
  /** When the last check ended, in milliseconds since the epoch. */
  checkedAt: number | null;
  /** A Novogent server is installed on this computer; the app updates it right after it restarts. */
  installed: boolean;
  local: { from: string; to: string } | null;
}

export interface DesktopBridge {
  readonly platform: "mac" | "windows" | "linux";
  readonly version: string;
  /**
   * On this computer's Novogent, the address of a picture on this computer, which an `<img>` shows
   * and the page cannot read; null elsewhere, and absent in an app from before it.
   */
  readonly pictureAddress?: ((path: string) => string) | null;
  setAttention(attention: DesktopAttention | null): void;
  notify(note: DesktopNote): void;
  /**
   * What the app needs to close this page while its window is hidden and follow the company
   * itself: what the person has read on this device (null on the sign-in page), and whether the
   * page holds something that would be lost (`busy`). Null while the page cannot say. Absent in an
   * app that keeps every page loaded.
   */
  setRest?(rest: { seen: Record<string, number> | null; busy: boolean } | null): void;
  /** This page's language; the menus and the tray take it while this company is in front. */
  setLanguage(language: string): void;
  /** The theme this page shows, for its own window's ground and buttons. */
  setTheme(theme: "light" | "dark"): void;
  /** Opens a path of this Novogent in the person's browser. */
  openInBrowser(path: string): void;
  openFile(request: OpenFileRequest): Promise<OpenFileResult>;
  /**
   * The small chat window this page is in, null in a company's own window: `quick` is the one quick
   * chat opens and puts away. Its page speaks for nobody: the company's window reports what waits.
   */
  readonly aside?: {
    readonly kind: "quick" | "chat";
    readonly onTop: boolean;
    setOnTop(on: boolean): void;
    /** Shows `path` in the company's own window and leaves this one. */
    openInMain(path: string): void;
    close(): void;
  } | null;
  /** Opens a chat, by its path, in a small window of its own. */
  openChatWindow?(path: string): void;
  /** Null where this computer cannot tell who is in front of it. */
  lockState?(): Promise<LockState | null>;
  /** Changes the lock once the system knows the person; returns what holds afterwards. */
  setLock?(after: LockAfter | null): Promise<LockState | null>;
  /**
   * Opens the application menu at `at`, in window pixels: Windows and Linux show no menu bar, so
   * the title bar's menu button stands in for it.
   */
  showMenu(at: { x: number; y: number }): void;
  /** Shows company `id` in this window's place. */
  switchCompany(id: string): void;
  /** Shows company `id` in a window of its own beside this one. */
  openCompanyWindow(id: string): void;
  /** Puts company `id` at place `to` of the app's list, which the Window menu's keys follow. */
  moveCompany?(id: string, to: number): void;
  /** Opens the address page for another company. */
  addCompany(): void;
  manageWorkspaces: (() => void) | null;
  openWorkspace(url: string): Promise<boolean>;
  /** Null where this app cannot open itself at login, as a development run on a Mac. */
  openAtLogin(): Promise<OpenAtLogin | null>;
  /** Returns what the system holds afterwards, unchanged when it refused. */
  setOpenAtLogin(on: boolean): Promise<OpenAtLogin | null>;
  /**
   * How this company is named and looks (its hue or own `#rrggbb`, and its logo), for every
   * company's switcher, the menus and the tray.
   */
  setCompanyLook(look: {
    name: string | null;
    hue: number;
    colour: string | null;
    logo: string | null;
  }): void;
  /** Every company in the app, at once and on each change. Returns the stop. */
  onCompanies(listener: (companies: DesktopCompany[]) => void): () => void;
  /** The update status, at once when there is one and on each change. Returns the stop. */
  onUpdate(listener: (status: UpdateStatus) => void): () => void;
  /** Asks the release channel now. */
  checkForUpdates(): Promise<void>;
  /**
   * What names this computer in one message to exactly this Bot and conversation (`from` of
   * `bots.send`), given once for each press the app itself saw; null when a Bot can do nothing on
   * this computer for it, and `missed` when only the press was missing.
   */
  markMessage?(place: {
    botId: string;
    topic: string | null;
  }): Promise<SentFrom | { missed: true } | null>;
  /**
   * Opens the app's own window about Bots on this computer; the page learns nothing of it. Null on
   * this computer's own Novogent, whose Bots run here already.
   */
  readonly openComputer?: (() => void) | null;
  /**
   * Installs what waits: a `ready` update quits, installs and reopens the app; with only `local`
   * the window turns to the installer page updating this computer's Novogent. False when there
   * was nothing to install.
   */
  installUpdate(): Promise<boolean>;
  /** Returns the stop. */
  onOpen(
    listener: (request: { path: string; focus: boolean; activeOnly?: boolean }) => void,
  ): () => void;
  /**
   * The window came back after `awayMs` hidden or minimized, or the computer woke from sleep: some
   * desktops never tell the page itself. Returns the stop.
   */
  onWake(
    listener: (wake: { reason: "shown"; awayMs: number } | { reason: "resumed" }) => void,
  ): () => void;
  /**
   * A Bot calls the person, or null once it stopped: a native note with Answer and Decline while the
   * window is not in front. Absent in an app from before calls.
   */
  ring?(ring: DesktopRing | null): void;
  /** Decline was pressed on the note of the ringing call `id`. Returns the stop. */
  onDecline?(listener: (id: string) => void): () => void;
  /** The person said on a note that they had not asked for the call of `botId`. Returns the stop. */
  onNotAsked?(listener: (botId: string) => void): () => void;
  /** A notification button was pressed: answer `decision` with `choice`. Returns the stop. */
  onAnswer(listener: (request: { decision: string; choice: string }) => void): () => void;
}

declare global {
  interface Window {
    novogentDesktop?: DesktopBridge;
  }
}

const bridge: DesktopBridge | undefined =
  typeof window === "undefined" ? undefined : window.novogentDesktop;

/** The small chat window of the desktop app this page is in, else null. */
export const asideWindow = bridge?.aside ?? null;

/** The bridge of a company's own window: it alone reports what waits, how it looks and the notes. */
const main = asideWindow ? undefined : bridge;

/** Opens a chat in a small window of its own; undefined where its menu has nothing to offer. */
export const openChatWindow = asideWindow?.kind === "chat" ? undefined : bridge?.openChatWindow;

/** Reads and changes when the desktop app locks; null in a browser. */
export const appLock =
  bridge?.lockState && bridge.setLock ? { read: bridge.lockState, set: bridge.setLock } : null;

/**
 * What a small chat window does by itself: it opens with the cursor in the message box, and Escape
 * puts quick chat away, once nothing in its page had a use for the key (an open layer, a reply to
 * stop, an edit to leave).
 */
export function useAsideWindow(): void {
  useEffect(() => {
    if (asideWindow) focusComposer(null);
  }, []);
  useEffect(() => {
    if (asideWindow?.kind !== "quick") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) return;
      if (document.querySelector("dialog[open], [role='dialog'], [role='menu'], [role='listbox']"))
        return;
      window.setTimeout(() => event.defaultPrevented || asideWindow.close());
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
}

/**
 * The address of a picture on the computer Novogent runs on, for an `<img>`: only in the desktop app
 * on that same computer, where the person can open the file anyway. Null everywhere else.
 */
export const pictureOnComputer: ((path: string) => string) | null = bridge?.pictureAddress ?? null;

/** Opens a working-folder file on this computer; null in a browser, which has no apps to hand it to. */
export const openOnComputer: ((request: OpenFileRequest) => Promise<OpenFileResult>) | null = bridge
  ? (request) => bridge.openFile(request)
  : null;

/**
 * The companies the desktop app holds, for the company switcher; null in a browser, where each
 * company is an address and a tab of its own.
 */
export function useDesktopCompanies(): DesktopCompany[] | null {
  const [companies, setCompanies] = useState<DesktopCompany[] | null>(null);
  useEffect(() => bridge?.onCompanies((list) => setCompanies(list)), []);
  return companies;
}

/** The desktop app's update status; null in a browser, and until the app first reports one. */
export function useDesktopUpdate(): UpdateStatus | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  useEffect(() => bridge?.onUpdate((next) => setStatus(next)), []);
  return status;
}

/** Asks the desktop app's release channel for an update now; null in a browser. */
export const checkForUpdates: (() => Promise<void>) | null = bridge
  ? () => bridge.checkForUpdates()
  : null;

/** Installs the update the desktop app offers; null in a browser. */
export const installUpdate: (() => Promise<boolean>) | null = bridge
  ? () => bridge.installUpdate()
  : null;

/** Shows another company in this window's place; null in a browser. */
export const switchCompany: ((id: string) => void) | null = bridge
  ? (id) => bridge.switchCompany(id)
  : null;

/** Shows another company in a window of its own beside this one; null in a browser. */
export const openCompanyWindow: ((id: string) => void) | null = bridge
  ? (id) => bridge.openCompanyWindow(id)
  : null;

/** Moves a company in the app's list; null in a browser, and in an app too old to keep an order. */
export const moveCompany = bridge?.moveCompany ?? null;

/** Opens the desktop app's address page for another company; null in a browser. */
export const addCompany: (() => void) | null = bridge ? () => bridge.addCompany() : null;

export const manageWorkspaces = bridge?.manageWorkspaces ?? null;

/** A new workspace must open in its own session, even before its first sign-in. */
export async function openWorkspace(url: string): Promise<void> {
  if (!bridge) return window.location.assign(url);
  if (!(await bridge.openWorkspace(url))) throw new Error("Cannot open workspace");
}

/** Reads and changes whether Novogent opens at login on this computer; null in a browser. */
export const openAtLogin: Pick<DesktopBridge, "openAtLogin" | "setOpenAtLogin"> | null = bridge
  ? {
      openAtLogin: () => bridge.openAtLogin(),
      setOpenAtLogin: (on) => bridge.setOpenAtLogin(on),
    }
  : null;

/**
 * The composer of the chat that just opened, once it has rendered. `left` is the composer of the
 * page being left (the home has one too), which stands until the chat replaces it.
 */
function focusComposer(left: HTMLElement | null): void {
  let tries = 0;
  const attempt = () => {
    const composer = document.getElementById("composer");
    if (composer && composer !== left) composer.focus();
    else if (tries++ < 40) window.setTimeout(attempt, 50);
  };
  attempt();
}

/**
 * Tells the desktop app this page's language and the theme it shows, on every page, signed in or
 * not, so the window's ground and buttons match from the sign-in page on; nothing in a browser.
 */
export function useDesktopLook(): void {
  const { i18n } = useTranslation();
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    bridge?.setLanguage(i18n.language);
  }, [i18n.language]);
  // What the page shows, not the choice: "System" reads as the system's theme here.
  useEffect(() => {
    if (resolvedTheme === "light" || resolvedTheme === "dark") bridge?.setTheme(resolvedTheme);
  }, [resolvedTheme]);
}

/** Connects the signed-in app frame to the desktop app; does nothing in a browser. */
export function useDesktopShell(roster: RosterState): void {
  const words = useRosterWords();
  const { t } = useTranslation();
  // The same query as Settings > Notifications on this window, so a change there applies at once.
  const overview = useQuery({
    ...orpc.notifications.overview.queryOptions({ input: {} }),
    enabled: main !== undefined,
    meta: { ownErrorState: true },
  });
  const choices = overview.data ?? (overview.isError ? UNREAD_CHOICES : undefined);
  const router = useRouter();
  const queryClient = useQueryClient();
  const sessionId = useQuery({ ...sessionQuery, enabled: false }).data?.session.id;
  const news = useRef<RosterNews | null>(null);
  // Rows can show before the live roster settles: the tray hears them at once, while notes wait
  // for a settled roster, so what was already there is never announced as new.
  const known = (roster.status !== "loading" || roster.rows.length > 0) && choices !== undefined;
  const settled = roster.status !== "loading";

  useEffect(() => () => main?.setAttention(null), [sessionId]);

  useEffect(() => {
    if (!main || !sessionId || !known || !choices) return;
    const say: NoteTranslate = (key, values) => t(key, values ?? {});
    main.setAttention(desktopAttention(roster.rows, roster.primaryId, choices, words, say));
    // The shell shows a note only while its window is not in front.
    if (!settled) return;
    news.current ??= new RosterNews();
    for (const note of news.current.hear(roster.rows, choices, words, say)) main.notify(note);
  }, [known, settled, roster.rows, roster.primaryId, words, choices, t, sessionId]);

  const busy = usePageHeld();
  const { seen } = roster;
  useEffect(() => {
    if (sessionId && settled) bridge?.setRest?.({ seen, busy });
  }, [sessionId, settled, seen, busy]);
  useEffect(() => () => bridge?.setRest?.(null), [sessionId]);

  useDesktopDecisions(choices);
  useDesktopBudget(choices);

  // The same query as the rail's colour, so a new name, colour or logo reaches the switchers at once.
  const appearance = useQuery({
    ...orpc.company.appearance.queryOptions(),
    enabled: main !== undefined,
    meta: { ownErrorState: true },
  });
  const name = appearance.data?.name ?? null;
  const hue = appearance.data?.hue;
  const colour = appearance.data?.colour ?? null;
  const logo = appearance.data?.logo ?? null;
  useEffect(() => {
    if (hue !== undefined) main?.setCompanyLook({ name, hue, colour, logo });
  }, [name, hue, colour, logo]);

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    // The device may have been signed out from another window while this computer slept.
    const stillSignedIn = async () => {
      if (!sessionId) return false;
      const current = await queryClient
        .fetchQuery({ ...sessionQuery, staleTime: 0, retry: false })
        .catch(() => undefined);
      if (!active || current === undefined) return false;
      if (current?.session.id === sessionId) return true;
      bridge.setAttention(null);
      return false;
    };
    const stopOpen = bridge.onOpen(async ({ path, focus, activeOnly }) => {
      if (activeOnly && !(await stillSignedIn())) return;
      const stays = router.state.location.pathname === path;
      const left = stays ? null : document.getElementById("composer");
      router.history.push(path);
      if (focus) focusComposer(left);
    });
    const stopAnswer = bridge.onAnswer(async ({ decision, choice }) => {
      if (!(await stillSignedIn())) return;
      try {
        await client.company.answer({ id: decision, choice, via: "notification" });
        if (!active) return;
        refreshDecisionLists(orpc, queryClient);
        void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
      } catch {
        if (await stillSignedIn())
          router.history.push(`/company/decisions/${encodeURIComponent(decision)}`);
      }
    });
    return () => {
      active = false;
      stopOpen();
      stopAnswer();
    };
  }, [queryClient, router, sessionId]);
}

/**
 * The ringing call as a native note of the desktop app, and the note a call leaves; a browser gets
 * that one as a push. The page plays the tone, so the note of a ringing call is silent.
 */
export function useDesktopCalls(
  call: RingingCall | null,
  onDecline: (id: string) => void,
  onNotAsked: (botId: string) => void,
): void {
  const { t } = useTranslation();
  const overview = useQuery({
    ...orpc.notifications.overview.queryOptions({ input: {} }),
    enabled: main !== undefined,
    meta: { ownErrorState: true },
  });
  const choices = useRef<NoteChoices>(UNREAD_CHOICES);
  choices.current = overview.data ?? UNREAD_CHOICES;
  useEffect(() => {
    const say: CallTranslate = (key, values) => t(key, values ?? {});
    main?.ring?.(call && desktopRing(call, say, true));
  }, [call, t]);
  useEffect(() => main?.onDecline?.(onDecline), [onDecline]);
  useEffect(() => main?.onNotAsked?.(onNotAsked), [onNotAsked]);
  useEffect(() => {
    if (!main) return;
    return followLive(client, (signal) => {
      if (signal.type !== "callNote") return;
      const say: NoteTranslate = (key, values) => t(key, values ?? {});
      const note = desktopCallNote(signal.note, choices.current, say);
      if (note) main.notify(note);
    });
  }, [t]);
}

/** A native note when a budget starts telling people or stops Bots while the app runs. */
function useDesktopBudget(choices: NoteChoices | undefined): void {
  const { t, i18n } = useTranslation();
  const botName = useBotNames();
  const state = useQuery({
    ...orpc.budget.state.queryOptions(),
    enabled: main !== undefined,
    meta: { ownErrorState: true },
  });
  const news = useRef<BudgetNews | null>(null);

  useEffect(() => {
    if (!main || !choices || !state.data) return;
    news.current ??= new BudgetNews();
    const say: NoteTranslate = (key, values) => t(key, values ?? {});
    const language = i18n.resolvedLanguage ?? i18n.language;
    for (const note of news.current.hear(state.data, choices, botName, say, language))
      main.notify(note);
  }, [state.data, choices, botName, t, i18n.resolvedLanguage, i18n.language]);
}

/**
 * A native note for each decision that starts waiting while the app runs; a button on it answers
 * through this page, signed in as the person.
 */
function useDesktopDecisions(choices: NoteChoices | undefined): void {
  const { t } = useTranslation();
  // Named as the Decisions screens name them: a Bot made a moment ago may still carry its profile
  // name in the roster, which a hidden window does not refresh.
  const botName = useBotNames();
  const pending = useQuery({
    ...orpc.company.waiting.queryOptions(),
    enabled: main !== undefined,
    meta: { ownErrorState: true },
  });
  const news = useRef<DecisionNews | null>(null);

  useEffect(() => {
    if (!main || !choices || !pending.data) return;
    news.current ??= new DecisionNews();
    const say: NoteTranslate = (key, values) => t(key, values ?? {});
    for (const note of news.current.hear(pending.data.decisions, choices, botName, say))
      main.notify(note);
  }, [pending.data, choices, botName, t]);
}

/**
 * Lets the desktop app close a hidden sign-in page: nobody is signed in, so nothing is followed.
 * A component of its own, because a render of the sign-in screen while it leaves would ask for the
 * session again and send a new owner home instead of to the welcome.
 */
export function DesktopSignedOut(): null {
  const busy = usePageHeld();
  useEffect(() => {
    bridge?.setRest?.({ seen: null, busy });
    return () => bridge?.setRest?.(null);
  }, [busy]);
  return null;
}
