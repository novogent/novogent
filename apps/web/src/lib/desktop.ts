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
import type { BotSpend, BudgetScope } from "@novogent/api/schemas/budget";
import {
  inQuietHours,
  levelHears,
  levelOf,
  type NotificationsOverview,
} from "@novogent/api/schemas/notifications";
import {
  budgetStanding,
  COMPANY_SCOPE,
  homeRosterRow,
  noteText,
  type RosterRow,
  type RosterState,
  type RosterSubtitle,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";

import { refreshDecisionLists } from "@/components/company/live";
import { useRosterWords } from "@/components/roster/words";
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

interface DesktopItem {
  id: string;
  name: string;
  line: string;
  topic?: string | null;
}

/**
 * The desktop app's own update, as its channel reports it: `checking` the channel, `downloading`
 * `next`, `ready` to install it, `failed` at the last check, else `idle`.
 */
export type UpdatePhase = "idle" | "checking" | "downloading" | "ready" | "failed";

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
  setAttention(
    attention: null | {
      waiting: DesktopItem[];
      unread: DesktopItem[];
      /** The Bot quick chat opens: the company's main Bot, which takes the work nobody keeps. */
      quickChat: { id: string; name: string } | null;
    },
  ): void;
  notify(
    note: { title: string; body: string; silent?: boolean; eventId?: string } & (
      | {
          botId: string;
          topic?: string | null;
          /** A decision waiting for the person, with up to two answer buttons. */
          decision?: { id: string; actions: { id: string; label: string }[] };
        }
      | { budget: BudgetScope }
    ),
  ): void;
  /** This page's language; the menus and the tray take it while this company is in front. */
  setLanguage(language: string): void;
  /** The theme this page shows, for its own window's ground and buttons. */
  setTheme(theme: "light" | "dark"): void;
  /** Opens a path of this Novogent in the person's browser. */
  openInBrowser(path: string): void;
  openFile(request: OpenFileRequest): Promise<OpenFileResult>;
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

/** The shell shows a line in a menu or a note, so a long last message travels cut. */
const LINE_MAX = 240;

/** The choices that shape a note when the person's own cannot be read: nothing of its text shows. */
const UNREAD_CHOICES: Pick<NotificationsOverview, "hideContent" | "quietHours" | "bots"> = {
  hideContent: true,
  quietHours: null,
  bots: { default: "all", bots: {} },
};

/** What a Bot's row asks the person for a note about, strongest first. */
type Need = "waiting" | "unread";

const needOf = (row: RosterRow): Need | null =>
  row.face === "waiting" ? "waiting" : row.unread ? "unread" : null;

/**
 * The composer of the chat that just opened, once it has rendered. `left` is the composer of the
 * page being left (the home has one too), which stands until the chat replaces it.
 */
function focusComposer(left: HTMLElement | null): void {
  let tries = 0;
  const attempt = () => {
    const composer = document.getElementById("composer");
    if (composer instanceof HTMLTextAreaElement && composer !== left) composer.focus();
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
    enabled: bridge !== undefined,
    meta: { ownErrorState: true },
  });
  const choices = overview.data ?? (overview.isError ? UNREAD_CHOICES : undefined);
  const router = useRouter();
  const queryClient = useQueryClient();
  const sessionId = useQuery({ ...sessionQuery, enabled: false }).data?.session.id;
  /** Each Bot's need at the last report, and the time and words of the last reply counted. */
  const told = useRef<{
    needs: Map<string, Need | null>;
    at: Map<string, number | null>;
    words: Map<string, string>;
  } | null>(null);
  // Rows can show before the live roster settles: the tray hears them at once, while notes wait
  // for a settled roster, so what was already there is never announced as new.
  const known = (roster.status !== "loading" || roster.rows.length > 0) && choices !== undefined;
  const settled = roster.status !== "loading";

  useEffect(() => () => bridge?.setAttention(null), [sessionId]);

  useEffect(() => {
    if (!bridge || !sessionId || !known || !choices) return;
    const hide = choices.hideContent;
    const lineOf = (line: RosterSubtitle): string =>
      (hide && line.kind === "message"
        ? t("notifications.note.replied")
        : hide && line.kind === "ask"
          ? words.need({ ...line.need, detail: null })
          : words.subtitle(line)
      ).slice(0, LINE_MAX);
    const item = (row: RosterRow): DesktopItem => ({
      id: row.id,
      name: row.bot.name,
      line: lineOf(row.subtitle),
    });
    const quick = homeRosterRow(roster.rows, roster.primaryId)?.bot;
    bridge.setAttention({
      waiting: roster.rows.filter((row) => row.face === "waiting").map(item),
      unread: roster.rows.filter((row) => row.unread && row.face !== "waiting").map(item),
      quickChat: quick ? { id: quick.id, name: quick.name } : null,
    });

    // A note when a Bot starts waiting, or has an unread reply newer than the last one this page
    // saw; the shell shows it only while its window is not in front. A reply that was already
    // there, which shows as unread once the Bot stops working, is not new. The first roster sets
    // the start.
    if (!settled) return;
    const needs = new Map(roster.rows.map((row) => [row.id, needOf(row)]));
    const state = told.current;
    if (!state) {
      told.current = {
        needs,
        at: new Map(roster.rows.map((row) => [row.id, row.at])),
        words: new Map(),
      };
      return;
    }
    const before = state.needs;
    state.needs = needs;
    const silent = inQuietHours(choices.quietHours, Date.now());
    for (const row of roster.rows) {
      const need = needs.get(row.id) ?? null;
      if (need === "waiting") {
        if (before.get(row.id) === "waiting") continue;
      } else {
        // Every newer reply is counted once the Bot rests; only one the person has not read is
        // news, even while an older one is still unread. The chat on screen showed it.
        if (row.at === null || row.busy || state.at.get(row.id) === row.at) continue;
        state.at.set(row.id, row.at);
        if (need !== "unread") continue;
        // A reply's time can move again once its stored copy is read; its words stay the same.
        const said = words.subtitle(row.subtitle);
        if (before.get(row.id) === "unread" && state.words.get(row.id) === said) continue;
        state.words.set(row.id, said);
      }
      if (!levelHears(levelOf(choices.bots, row.id), need === "waiting" ? "ask" : "reply"))
        continue;
      const eventId =
        row.subtitle.kind === "ask" ? `ask:${row.subtitle.ask.id}` : `reply:${row.at}`;
      bridge.notify({
        botId: row.id,
        eventId,
        title: row.bot.name,
        body: lineOf(row.subtitle),
        silent,
      });
    }
  }, [known, settled, roster.rows, words, choices, t, sessionId]);

  useDesktopDecisions(choices);
  useDesktopBudget(choices);

  // The same query as the rail's colour, so a new name, colour or logo reaches the switchers at once.
  const appearance = useQuery({
    ...orpc.company.appearance.queryOptions(),
    enabled: bridge !== undefined,
    meta: { ownErrorState: true },
  });
  const name = appearance.data?.name ?? null;
  const hue = appearance.data?.hue;
  const colour = appearance.data?.colour ?? null;
  const logo = appearance.data?.logo ?? null;
  useEffect(() => {
    if (hue !== undefined) bridge?.setCompanyLook({ name, hue, colour, logo });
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
        refreshDecisionLists(queryClient);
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
 * A native note when a budget starts telling people or stops Bots while the app runs, as Web Push
 * tells the browsers: a Bot's own budget is about that Bot, a team's and the company's about no one
 * Bot. What already held when the app opened is on the Budget screen.
 */
function useDesktopBudget(
  choices: Pick<NotificationsOverview, "hideContent" | "quietHours" | "bots"> | undefined,
): void {
  const { t, i18n } = useTranslation();
  const botName = useBotNames();
  const state = useQuery({
    ...orpc.budget.state.queryOptions(),
    enabled: bridge !== undefined,
    meta: { ownErrorState: true },
  });
  const told = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!bridge || !choices || !state.data) return;
    const data = state.data;
    const news = new Map<
      string,
      { event: "warned" | "stopped"; scope: BudgetScope; plan?: BotSpend["stopPlan"] }
    >();
    const add = (event: "warned" | "stopped", scope: BudgetScope) =>
      news.set(JSON.stringify([event, scope.botId, scope.team]), { event, scope });
    for (const scope of data.warned) add("warned", scope);
    for (const bot of data.bots) {
      if (bot.stoppedBy === "company") add("stopped", COMPANY_SCOPE);
      else if (bot.stoppedBy === "team") add("stopped", { botId: null, team: bot.stopTeam });
      else if (bot.stoppedBy === "bot") add("stopped", { botId: bot.botId, team: null });
      else if (bot.stopPlan)
        news.set(JSON.stringify(["plan", bot.stopPlan.name, bot.stopPlan.resetsAt]), {
          event: "stopped",
          scope: COMPANY_SCOPE,
          plan: bot.stopPlan,
        });
    }
    const known = told.current;
    told.current = new Set(news.keys());
    if (!known) return;
    const silent = inQuietHours(choices.quietHours, Date.now());
    for (const [key, { event, scope, plan }] of news) {
      if (known.has(key)) continue;
      const { botId, team } = scope;
      if (!levelHears(levelOf(choices.bots, botId ?? ""), "budget")) continue;
      const standing = budgetStanding(data, scope);
      if (!standing.rule && !plan) continue;
      const text = noteText(
        {
          kind: "budget",
          botId: botId ?? "",
          botName: botId ? botName(botId) : "",
          team: team ?? "",
          teamName: data.teams.find((each) => each.lead === team)?.name ?? "",
          event,
          spentCents: standing.spentCents,
          limitCents: standing.rule?.limitCents ?? 0,
          plan: plan ?? null,
        },
        (name, values) => t(name, values ?? {}),
        { hideContent: choices.hideContent, language: i18n.resolvedLanguage ?? i18n.language },
      );
      if (!text) continue;
      bridge.notify({
        title: text.title,
        body: text.body.slice(0, LINE_MAX),
        silent,
        budget: { botId, team },
        eventId: plan
          ? key
          : `${data.month}:${event}:${standing.rule?.limitCents}:${standing.rule?.warnPercent}`,
      });
    }
  }, [state.data, choices, botName, t, i18n.resolvedLanguage, i18n.language]);
}

/**
 * A native note for each escalation that starts waiting while the app runs, with the
 * recommendation and one other option as buttons; a button answers it through this page, signed
 * in as the person. A Bot's request to have its computer taken over gets a note that opens its
 * chat. What already waited when the app opened is on the Decisions screen and in the Hub.
 */
function useDesktopDecisions(
  choices: Pick<NotificationsOverview, "hideContent" | "quietHours" | "bots"> | undefined,
): void {
  const { t } = useTranslation();
  // Named as the Decisions screens name them: a Bot made a moment ago may still carry its profile
  // name in the roster, which a hidden window does not refresh.
  const botName = useBotNames();
  const pending = useQuery({
    ...orpc.company.waiting.queryOptions(),
    enabled: bridge !== undefined,
    meta: { ownErrorState: true },
  });
  const told = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!bridge || !choices || !pending.data) return;
    const waiting = pending.data.decisions.filter(
      (view) => view.kind === "escalation" || view.kind === "takeover" || view.kind === "review",
    );
    const known = told.current;
    told.current = new Set(waiting.map((view) => view.id));
    if (!known) return;
    const silent = inQuietHours(choices.quietHours, Date.now());
    for (const view of waiting) {
      if (known.has(view.id) || !view.bot) continue;
      if (
        !levelHears(
          levelOf(choices.bots, view.bot),
          view.kind === "takeover" || view.kind === "review" ? view.kind : "decision",
        )
      )
        continue;
      if (view.kind === "review") {
        const text = noteText(
          {
            kind: "review",
            botId: view.bot,
            botName: botName(view.bot),
            decisionId: view.id,
            title: view.title ?? "",
          },
          (key, values) => t(key, values ?? {}),
          { hideContent: choices.hideContent },
        );
        // Opening it goes to the Bot's chat, where its card takes the verdicts.
        if (text)
          bridge.notify({
            botId: view.bot,
            topic: view.topic,
            eventId: view.id,
            title: text.title,
            body: text.body,
            silent,
          });
        continue;
      }
      if (view.kind === "takeover") {
        const text = noteText(
          {
            kind: "takeover",
            botId: view.bot,
            botName: botName(view.bot),
            decisionId: view.id,
            step: view.title ?? "",
          },
          (key, values) => t(key, values ?? {}),
          { hideContent: choices.hideContent },
        );
        // Opening it goes to the Bot's chat, where its card takes the computer over.
        if (text)
          bridge.notify({
            botId: view.bot,
            topic: view.topic,
            eventId: view.id,
            title: text.title,
            body: text.body,
            silent,
          });
        continue;
      }
      const recommended = view.options.find((option) => option.id === view.recommendation);
      const other = view.options.find((option) => option.id !== view.recommendation);
      const text = noteText(
        {
          kind: "decision",
          botId: view.bot,
          botName: botName(view.bot),
          decisionId: view.id,
          title: view.title ?? "",
          recommendation: recommended?.label ?? null,
          actions: [recommended, other].filter((option) => option !== undefined),
        },
        (key, values) => t(key, values ?? {}),
        { hideContent: choices.hideContent },
      );
      if (!text) continue;
      bridge.notify({
        botId: view.bot,
        eventId: view.id,
        title: text.title,
        body: text.body.slice(0, LINE_MAX),
        silent,
        decision: { id: view.id, actions: text.actions ?? [] },
      });
    }
  }, [pending.data, choices, botName, t]);
}
