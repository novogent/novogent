import { chatOnScreen } from "@/components/notifications/opening";
import { LIST_WIDTH } from "@novogent/api/schemas/appearance";
import {
  appShortcut,
  blockRows,
  botNumber,
  LOOSE_PLACE,
  movePlace,
  neighbourBot,
  orderSections,
  rosterBlocks,
  speechLanguageOf,
  useAppearance,
  useGroups,
  useRoster,
  type AppearanceState,
  type RosterFilter,
  type RosterState,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { useNavigate, useParams, useRouterState } from "@tanstack/react-router";
import { cn } from "@novogent/ui/lib/utils";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useWaitingRequests } from "@/components/access/use-waiting-requests";
import { BotLooks, type FaceLook } from "@/components/bot-face";
import { IncomingCallLayer } from "@/components/call/incoming";
import type { MentionMember } from "@/components/chat/mention";
import { useCompanyFavicon } from "@/components/company/appearance";
import { useCompanyLive } from "@/components/company/live";
import { GiveTaskSheet } from "@/components/give-task/give-task-sheet";
import { NotificationsLayer } from "@/components/notifications/layer";
import { PageProofsLayer } from "@/components/page-proofs/layer";
import { PaletteLayer } from "@/components/palette/layer";
import { applePlatform } from "@/components/palette/state";
import { useDeleteTarget } from "@/components/topics/delete-target";
import { useIconTarget } from "@/components/topics/icon-target";
import { useAccountAppearance } from "@/components/settings/account-appearance";
import { useLanguage } from "@/components/settings/preferences";
import { useReaderZone } from "@/components/settings/time-zone";
import { client } from "@/utils/orpc";
import { useAsideWindow, useDesktopShell } from "@/lib/desktop";
import { useCompanyZone } from "@/lib/server-clock";
import { useFrameTitleBar, useTitleBar } from "@/lib/title-bar";

import { browserStorage, useOnline, usePageVisible, useWide } from "./browser";
import { useChatPage } from "./chat-page";
import { FrameNav } from "./frame-nav";
import { MenuDrawer } from "./menu-drawer";
import { Rail } from "./rail";
import { ScrollRoot } from "./scroll-root";
import {
  ShellContext,
  type Naming,
  type RosterLayout,
  type ShellState,
  type SpeechLanguageState,
  type TimeZoneState,
} from "./shell-context";
import { Sidebar } from "./sidebar";
import { TabBar, useTabPage } from "./tab-bar";
import { WindowMenuButton } from "./title-bar";

/**
 * The signed-in app frame. Phones show the routed page alone (the home is the roster, every other
 * page is pushed with a back control). From 900 px the frame is black in both themes and draws in
 * the dark palette: the page rail, open or folded to its icons, and an island 8 px in from the
 * window's edges in the page's own theme, which holds the list of Bots and the chat's white panel
 * on the chat pages and the routed page elsewhere, the list kept mounted but hidden. The pane is always the same element, so
 * crossing 900 px or leaving the chats never remounts what is open in it, and the section being
 * named and the folded sections live here, above both. The fold button, back and forward, the
 * list's head and the open page's bar share one line, the frame's first row (frame-nav.tsx). In the
 * desktop app that row is the window's title bar, with a row over the island where the window's
 * buttons stand at its end (src/lib/title-bar.ts). Where they stand at its start they are on the
 * same line, the island reaches the window's top, and the frame's ground over it and the top rows
 * of its columns (`island-top:title-bar`) are the title bar too; the folded rail is narrower than
 * those buttons, so there the row's black steps out over the island's corner.
 */
export function Shell({ children }: { children: ReactNode }) {
  const params = useParams({ strict: false });
  const selectedId = params.botId ?? null;
  const viewing = useRouterState({
    select: ({ location }) => chatOnScreen(location.pathname, location.searchStr),
  });
  const visible = usePageVisible();
  const online = useOnline();
  const roster = useRoster({
    client,
    storage: browserStorage,
    viewing: visible ? viewing : null,
    online,
  });
  const groups = useGroups({
    client,
    storage: browserStorage,
    viewing: visible ? (params.groupId ?? null) : null,
  });
  const [naming, setNaming] = useState<Naming | null>(null);
  const [listFilter, setListFilter] = useState<RosterFilter>("all");
  const access = useWaitingRequests();
  const chats = useChatPage();
  const appearance = useAppearance({ client, storage: browserStorage, visible });
  useAccountAppearance(appearance);
  useReaderZone(appearance, visible);
  useCompanyZone();
  const layout = useRosterLayout(roster, appearance);
  const { listFolded: folded, listWidth, railFolded } = appearance.appearance;
  const { update } = appearance;
  const setFolded = useCallback((next: boolean) => update({ listFolded: next }), [update]);
  const setRailFolded = useCallback((next: boolean) => update({ railFolded: next }), [update]);
  const setListWidth = useCallback(
    (width: number | null) => update({ listWidth: width }),
    [update],
  );
  const { panelWidth: panelWidthValue } = appearance.appearance;
  const panelWidth = useMemo(
    () => ({
      width: panelWidthValue,
      set: (width: number | null) => update({ panelWidth: width }),
    }),
    [panelWidthValue, update],
  );
  const { stepsOpen: stepsOpenValue } = appearance.appearance;
  const stepsOpen = useMemo(
    () => ({ open: stepsOpenValue, set: (open: boolean) => update({ stepsOpen: open }) }),
    [stepsOpenValue, update],
  );
  const { lookout: lookoutValue } = appearance.appearance;
  const lookout = useMemo(
    () => ({ on: lookoutValue, set: (on: boolean) => update({ lookout: on }) }),
    [lookoutValue, update],
  );
  const [appLanguage] = useLanguage();
  const { speechLanguage: speechSetting } = appearance.appearance;
  const speechLanguage = useMemo<SpeechLanguageState>(
    () => ({
      setting: speechSetting,
      spoken: speechLanguageOf(speechSetting, appLanguage),
      set: (setting) => update({ speechLanguage: setting }),
    }),
    [speechSetting, appLanguage, update],
  );
  const { timeZone: zoneSetting } = appearance.appearance;
  const timeZone = useMemo<TimeZoneState>(
    () => ({ setting: zoneSetting, set: (setting) => update({ timeZone: setting }) }),
    [zoneSetting, update],
  );
  const [card, setCard] = useState<HTMLDivElement | null>(null);
  const [side, setSide] = useState<HTMLDivElement | null>(null);
  const keyboardMove = useBotKeys(roster, layout, selectedId);
  const wide = useWide();
  const tabs = useTabPage();
  const [editing, setEditing] = useState(false);
  const editMenu = useCallback(() => setEditing(true), []);
  const [giving, setGiving] = useState(false);
  const [giveTo, setGiveTo] = useState<string | null>(null);
  const giveTask = useCallback((botId?: string) => {
    setGiveTo(botId ?? null);
    setGiving(true);
  }, []);
  useDocumentTitle(roster, selectedId, visible);
  useCompanyFavicon();
  useCompanyLive();
  useDesktopShell(roster);
  useAsideWindow();
  useFrameTitleBar(wide);
  useFoldKey("foldList", wide && chats, folded, setFolded);
  useFoldKey("foldRail", wide, railFolded, setRailFolded);
  // Window buttons at the end of the row (Windows, most of Linux) need a title bar over the island;
  // at its start (a Mac) they sit in the frame's first row and the island reaches the window's top.
  const { overlay, leading } = useTitleBar();
  const trailing = wide && overlay && !leading;
  const islandTop = wide && overlay && leading;
  // With the rail folded, its width alone holds the fold button; a Mac's window buttons reach past
  // it, and back and forward stay beside them unless the list is folded to its faces too.
  const notched = islandTop && railFolded;
  const faces = chats && folded;
  const railHistory = railFolded && !trailing && (!notched || faces);

  // Every face in the frame wears its Bot's look, or its picture, as the roster has it.
  const looks = useMemo(
    () =>
      new Map<string, FaceLook>(
        roster.rows.map((row) => [row.id, { avatar: row.bot.avatar, image: row.bot.image }]),
      ),
    [roster.rows],
  );
  // Words anywhere in the app may name a Bot, by its name or its profile's.
  const mentions = useMemo(
    () =>
      roster.rows.map((row): MentionMember => ({
        id: row.id,
        name: row.bot.name,
        handle: row.id,
        hue: hueForBot(row.bot),
      })),
    [roster.rows],
  );

  const shell = useMemo<ShellState>(
    () => ({
      roster,
      layout,
      groups,
      access,
      selectedId,
      naming,
      setNaming,
      keyboardMove,
      wide,
      side,
      listFilter,
      setListFilter,
      panelWidth,
      stepsOpen,
      lookout,
      speechLanguage,
      timeZone,
      giveTask,
      editMenu,
      mentions,
    }),
    [
      roster,
      layout,
      groups,
      access,
      selectedId,
      naming,
      keyboardMove,
      wide,
      side,
      listFilter,
      panelWidth,
      stepsOpen,
      lookout,
      speechLanguage,
      timeZone,
      giveTask,
      editMenu,
      mentions,
    ],
  );

  return (
    <ShellContext.Provider value={shell}>
      <BotLooks.Provider value={looks}>
        <ScrollRoot.Provider value={wide ? card : null}>
          <div
            data-island-top={islandTop ? "" : undefined}
            className={cn(
              // On its side, a phone's camera and round corners take room from both edges.
              "flex pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)]",
              wide ? "relative h-dvh overflow-hidden bg-frame" : "min-h-pane bg-bg",
              // The room over the island: its 8 px gap, or the title bar that holds trailing buttons.
              trailing
                ? "[--ng-frame-top:var(--ng-titlebar-h)] [--ng-nav-h:max(3.25rem,var(--ng-titlebar-h))]"
                : islandTop
                  ? // The first row is the system's title bar: every bar on it is that high, less the
                    // gaps over it, and its round buttons fit the lowest of them.
                    "[--ng-frame-top:0.25rem] [--ng-nav-h:var(--ng-titlebar-h)] [--ng-bar-control:min(2.04rem,calc(var(--ng-titlebar-h)_-_1.25rem))]"
                  : "[--ng-frame-top:0.5rem] [--ng-nav-h:4.25rem]",
              railFolded ? "[--ng-rail-w:3.5rem]" : "[--ng-rail-w:18rem]",
              wide && NAV_WIDTH[railHistory ? (notched ? "faces" : "rail") : "full"],
              // How far the row's black, or its buttons, reach over the island.
              railFolded && !railHistory
                ? "[--ng-notch:calc(var(--ng-nav-w)_-_var(--ng-rail-w))]"
                : "[--ng-notch:0px]",
              // Folded to faces, the list starts under that black and ends the panel's gap past it.
              notched && faces
                ? "[--ng-faces-top:calc(var(--ng-nav-h)_-_0.25rem)] [--ng-faces-w:calc(var(--ng-nav-w)_-_var(--ng-rail-w)_+_0.5rem)]"
                : "[--ng-faces-top:0px] [--ng-faces-w:4.75rem]",
            )}
          >
            {wide ? (
              <FrameNav
                folded={railFolded}
                onFold={setRailFolded}
                history={!railHistory}
                notch={notched ? (faces ? "faces" : "full") : null}
              />
            ) : null}
            {wide ? <Rail folded={railFolded} history={railHistory} /> : null}
            {/* Always the third child, the island the third inside it and the card the second
                  inside that, so the open page keeps its place when the frame comes and goes. */}
            <div
              className={cn(
                "flex min-w-0 flex-1 flex-col",
                // The floating tab bar: 4rem high, 1rem over the safe area.
                tabs && "pb-[calc(5rem+env(safe-area-inset-bottom))]",
                islandTop && "relative",
              )}
            >
              {islandTop ? (
                // The frame's ground over the island, and on the chat pages the island's over the
                // white panel, before anything in the island, whose own rows and controls follow.
                <div
                  aria-hidden
                  className={cn(
                    "island-top:title-bar absolute start-(--ng-notch) end-0 top-0",
                    chats
                      ? "h-[calc(var(--ng-frame-top)+0.25rem)]"
                      : notched
                        ? "h-(--ng-nav-h)"
                        : "h-(--ng-frame-top)",
                  )}
                />
              ) : null}
              {trailing ? (
                <div className="title-bar scheme-dark ms-(--ng-notch) flex h-(--ng-titlebar-h) flex-none items-center justify-end pe-[max(0.25rem,var(--ng-titlebar-end))] text-ink">
                  <WindowMenuButton />
                </div>
              ) : null}
              <div
                className={cn(
                  wide && "relative m-2 ms-0 flex min-h-0 flex-1 overflow-hidden rounded-3xl bg-bg",
                  trailing && "mt-0",
                  islandTop && "mt-(--ng-frame-top)",
                )}
              >
                {wide ? (
                  <Sidebar
                    away={!chats}
                    folded={folded}
                    onFold={setFolded}
                    width={listWidth ?? LIST_WIDTH.usual}
                    onResize={setListWidth}
                    // Folded, the column keeps the faces. Open, it leaves the panel at
                    // least 28rem.
                    className={cn(
                      "flex-none",
                      folded
                        ? "w-(--ng-faces-w)"
                        : "w-(--ng-list-w) max-w-[max(15rem,calc(100vw-28.75rem-var(--ng-rail-w)))]",
                    )}
                  />
                ) : null}
                {/* Beside the list a chat is a white panel inside the grey island. */}
                <div
                  ref={setCard}
                  data-pane={wide ? "" : undefined}
                  className={cn(
                    wide &&
                      "relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto bg-bg [--ng-pane-h:calc(100dvh_-_var(--ng-frame-top)_-_0.5rem)]",
                    // A page alone in the island: its bar on the frame's first row, or the whole
                    // page under that row where its black covers the island's corner.
                    wide &&
                      !chats &&
                      (notched
                        ? "mt-[calc(var(--ng-nav-h)_-_0.25rem)] [--ng-page-lead:0.5rem] [--ng-pane-h:calc(100dvh_-_var(--ng-nav-h)_-_0.5rem)]"
                        : !trailing &&
                          (islandTop
                            ? "[--ng-bar-h:calc(var(--ng-titlebar-h)_-_0.5rem)]"
                            : "[--ng-bar-h:4rem]")),
                    wide &&
                      chats &&
                      "scheme-panel my-2 me-2 rounded-2xl [--ng-bar-h:3rem] min-[1200px]:min-w-90 [--ng-pane-h:calc(100dvh_-_var(--ng-frame-top)_-_1.5rem)]",
                    chats &&
                      islandTop &&
                      "mt-1 [--ng-bar-h:calc(var(--ng-titlebar-h)_-_1rem)] [--ng-pane-h:calc(100dvh_-_var(--ng-frame-top)_-_1.25rem)]",
                  )}
                >
                  {children}
                </div>
                {wide ? (
                  <div
                    ref={setSide}
                    className={cn(
                      "contents",
                      islandTop
                        ? "[--ng-bar-h:calc(var(--ng-titlebar-h)_-_1rem)]"
                        : "[--ng-bar-h:3rem]",
                    )}
                  />
                ) : null}
              </div>
            </div>
          </div>
        </ScrollRoot.Provider>
        {tabs ? <TabBar onGive={giveTask} /> : null}
        {/* Beside the tabs, not in them, so an open sheet stays open past 900 px. */}
        <GiveTaskSheet open={giving} onOpenChange={setGiving} botId={giveTo} />
        {editing ? (
          <Suspense fallback={null}>
            <MenuEditor onClose={() => setEditing(false)} />
          </Suspense>
        ) : null}
        {wide ? null : <MenuDrawer />}
        <PaletteLayer />
        <NotificationsLayer roster={roster} />
        <IncomingCallLayer />
        <PageProofsLayer />
        <TopicIconLayer />
        <TopicDeleteLayer />
      </BotLooks.Provider>
    </ShellContext.Provider>
  );
}

/**
 * How far the frame's first row reaches: the window's buttons (or the rail's inset), then the fold
 * button with back and forward, or alone in the rail's width, or alone up to the faces' gap.
 */
const NAV_WIDTH = {
  full: "[--ng-nav-w:max(var(--ng-rail-w),calc(max(0.8125rem,var(--ng-titlebar-start))_+_7rem))] pointer-coarse:[--ng-nav-w:max(var(--ng-rail-w),calc(max(0.8125rem,var(--ng-titlebar-start))_+_9.625rem))]",
  rail: "[--ng-nav-w:var(--ng-rail-w)]",
  faces: "[--ng-nav-w:max(7.75rem,calc(var(--ng-titlebar-start)_+_2.25rem))]",
};

const TopicIconSheet = lazy(async () => ({
  default: (await import("@/components/topics/icon-sheet")).TopicIconSheet,
}));

/** The sheet for a topic's icon, loaded when a topic's menu first asks for it. */
function TopicIconLayer() {
  return useIconTarget() ? (
    <Suspense fallback={null}>
      <TopicIconSheet />
    </Suspense>
  ) : null;
}

const TopicDeleteSheet = lazy(async () => ({
  default: (await import("@/components/topics/delete-sheet")).TopicDeleteSheet,
}));

/** The question before a topic is deleted, loaded when a topic's menu first asks it. */
function TopicDeleteLayer() {
  return useDeleteTarget() ? (
    <Suspense fallback={null}>
      <TopicDeleteSheet />
    </Suspense>
  ) : null;
}

const MenuEditor = lazy(async () => ({ default: (await import("./menu-editor")).MenuEditor }));

/** The person's order and folds of the roster's sections, kept in their appearance. */
function useRosterLayout(roster: RosterState, appearance: AppearanceState): RosterLayout {
  const { sectionOrder, foldedSections } = appearance.appearance;
  const { update } = appearance;
  const ordered = useMemo(
    () => orderSections(roster.sections, sectionOrder),
    [roster.sections, sectionOrder],
  );
  const folded = useMemo(() => new Set(foldedSections), [foldedSections]);
  const setFolded = useCallback(
    (id: string, fold: boolean) => {
      // Folds of deleted sections go with the next change.
      const known = new Set([LOOSE_PLACE, ...roster.sections.map((section) => section.id)]);
      const rest = foldedSections.filter((each) => each !== id && known.has(each));
      update({ foldedSections: fold ? [...rest, id] : rest });
    },
    [foldedSections, roster.sections, update],
  );
  const move = useCallback(
    (id: string, to: number) => update({ sectionOrder: movePlace(ordered, id, to) }),
    [ordered, update],
  );
  return useMemo(
    () => ({ sections: ordered.sections, looseAt: ordered.looseAt, folded, setFolded, move }),
    [ordered, folded, setFolded, move],
  );
}

/**
 * A fold key, while its column is on screen: ⌘/Ctrl+B folds the list of Bots to their faces and
 * ⌘/Ctrl+Shift+B the page rail to its icons, or opens it again.
 */
function useFoldKey(
  key: "foldList" | "foldRail",
  shown: boolean,
  folded: boolean,
  setFolded: (folded: boolean) => void,
) {
  const latest = useRef(folded);
  latest.current = folded;
  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      const shortcut = appShortcut(
        {
          key: event.key,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey,
          altGraph: event.getModifierState("AltGraph"),
        },
        applePlatform,
      );
      if (shortcut !== key || event.repeat || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      setFolded(!latest.current);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [key, shown, setFolded]);
}

/** "Ada · Novogent" on a Bot's pages, and "(2) …" while the tab is in the background with news. */
function useDocumentTitle(roster: RosterState, selectedId: string | null, visible: boolean) {
  const { t } = useTranslation();
  const name = selectedId
    ? (roster.rows.find((row) => row.id === selectedId)?.bot.name ?? selectedId)
    : null;
  const unread = roster.unreadCount;
  useEffect(() => {
    const app = t("app.name");
    const title = name ? t("shell.title", { name, app }) : app;
    document.title =
      !visible && unread > 0 ? t("shell.titleUnread", { count: unread, title }) : title;
  }, [name, unread, visible, t]);
}

/**
 * Alt+Up and Alt+Down walk the roster's Bots in the order the sidebar shows them, and ⌘/Ctrl+1 to 9
 * open the Bot at that place. Returns true right after such a move, so the selection moves there
 * without gliding.
 */
function useBotKeys(roster: RosterState, layout: RosterLayout, selectedId: string | null): boolean {
  const navigate = useNavigate();
  const [moved, setMoved] = useState(false);
  const order = useMemo(
    () =>
      blockRows(
        rosterBlocks({
          rows: roster.rows,
          groups: [],
          sections: layout.sections,
          looseAt: layout.looseAt,
          folded: layout.folded,
          selectedId,
        }),
      ),
    [roster.rows, layout, selectedId],
  );
  const latest = useRef({ order, selectedId });
  latest.current = { order, selectedId };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const place = botNumber(
        {
          key: event.key,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          altKey: event.altKey,
          shiftKey: event.shiftKey,
          altGraph: event.getModifierState("AltGraph"),
        },
        applePlatform,
      );
      if (place !== null) {
        const target = latest.current.order[place - 1]?.id;
        if (!target || document.querySelector("dialog[open]")) return;
        event.preventDefault();
        event.stopPropagation();
        setMoved(true);
        void navigate({ to: "/bots/$botId", params: { botId: target } });
        return;
      }
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      // An open sheet or the search palette keeps its keys; the page behind it stays put.
      if (document.querySelector("dialog[open]")) return;
      const next = neighbourBot(
        latest.current.order,
        latest.current.selectedId,
        event.key === "ArrowUp" ? -1 : 1,
      );
      if (!next) return;
      event.preventDefault();
      // The app's own shortcut: the field that has focus (a composer's Up) does not see it.
      event.stopPropagation();
      setMoved(true);
      void navigate({ to: "/bots/$botId", params: { botId: next } });
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [navigate]);

  useEffect(() => {
    if (!moved) return;
    const timer = setTimeout(() => setMoved(false), 400);
    return () => clearTimeout(timer);
  }, [moved, selectedId]);

  return moved;
}
