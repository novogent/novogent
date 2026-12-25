import {
  knownMenu,
  MORE_TITLES,
  moreSections,
  railAppAt,
  railAppPage,
  railAppPath,
  type RailEntry,
  railLayout,
  railPageAt,
  viewPath,
} from "@novogent/core";
import { useMenuChanges, useRailMenu } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  ChevronUp,
  CirclePause,
  CloudOff,
  Ellipsis,
  ListTree,
  MessagesSquare,
  Settings,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";

import { AppIcon } from "@/components/apps/app-icon";
import { useCompanyLook } from "@/components/company/appearance";
import { deferPopup } from "@/components/deferred-popup";
import { useForYou } from "@/components/for-you/use-for-you";
import { PaletteButton } from "@/components/palette/button";
import { UpdateButton } from "@/components/update/button";
import { SecurityUpdateRow } from "@/components/update/security";
import { orpc } from "@/utils/orpc";

import { useChatPage } from "./chat-page";
import { ChatsBadgeWords, ChatsCount, RailCount } from "./chats-badge";
import { CompanyHead } from "./company-switcher";
import { RAIL_ID } from "./frame-nav";
import { HistoryButtons } from "./history-buttons";
import {
  dropOnMenu,
  FirstDrop,
  GroupDrops,
  MENU_LIFTED,
  MenuDrag,
  PageDrops,
  useGroupDrag,
  usePageDrag,
  usePagePlace,
} from "./menu-drag";
import { setMenuOpen } from "./menu-state";
import {
  RAIL_ICON,
  RAIL_LINK_ACTIVE,
  RailFolded,
  railCurrent,
  railItem,
  railLabel,
  railName,
  railSubCurrent,
  railSubItem,
  type RailPlace,
} from "./rail-item";
import { useShell } from "./shell-context";
import { useRailEntry } from "./rail-entry";

const MoreMenu = deferPopup("menu", () =>
  import("./rail-menus-popup").then((module) => module.MoreMenuPopup),
);

/** The rail's hairline between its parts. */
function Divider({ className, ...props }: { className?: string; "data-rail-room"?: "" }) {
  return (
    <span aria-hidden className={cn("mx-2 block h-px flex-none bg-line", className)} {...props} />
  );
}

/**
 * The page rail on the frame's black in the dark palette in both themes. In the wide frame it is
 * 288 px under the frame's first row (frame-nav.tsx): the workspace and account button,
 * search, Chats and as many pins as fit. The foot holds pending updates, a pause in effect, More and
 * Settings. More opens upward into a list of every other page, in the rail's own rows. Folded, it
 * keeps the same rows as icons with tooltips. The phone drawer shows every pin, scrolling between
 * its head and foot on short screens. Its page bar has search.
 * Pages and groups are dragged into the person's order where they stand, out of More's list or onto
 * its row, and each drop is saved with an undo.
 */
export function Rail({
  place = "frame",
  folded = false,
  history = false,
}: {
  place?: "frame" | "drawer";
  folded?: boolean;
  /** Whether it holds back and forward, which the frame's first row has no room for. */
  history?: boolean;
}) {
  const { t } = useTranslation();
  const path = useRouterState({
    select: (state) => state.location.pathname.replace(/\/+$/, "") || "/",
  });
  const lastChat = useLastChat(path);
  const chats = useChatPage();
  const drawer = place === "drawer";
  const at: RailPlace = drawer ? "drawer" : folded ? "folded" : "frame";
  const iconOnly = at === "folded";
  const app = railAppAt(path);
  const menu = useRailMenu();
  const view = useRouterState({ select: (state) => state.location.search.view });
  const selectedView =
    path === "/company/views" &&
    menu.entries.some((entry) => entry.kind === "view" && entry.view.name === view);
  const here = app ? railAppPath(app) : selectedView && view ? viewPath(view) : railPageAt(path);
  const settings = /^\/settings(\/|$)/.test(path) || path === "/people";
  const pages = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [listOpen, setListOpen] = useState(false);
  const expanded = listOpen && !iconOnly;
  const open = iconOnly ? null : (app?.name ?? null);
  const current = menu.entries.find((entry) => entry.to === here);
  const subHere = app && current?.kind === "app" ? railAppPage(current.app.pages, app.page) : null;
  const fit = useRowsThatFit(pages, expanded);
  const layout = useMemo(
    () => knownMenu(menu.layout, new Set(menu.entries.map((entry) => entry.id))),
    [menu.layout, menu.entries],
  );
  const { groups, more, full } = railLayout(
    menu.entries,
    layout,
    drawer ? Infinity : fit,
    open,
    iconOnly,
  );
  const { editMenu } = useShell();
  const changes = useMenuChanges();
  const [moreOpen, setMoreOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  // Until every list is here, a save would drop the pages the rail does not know yet.
  const { state } = menu;
  const still = !state || changes.busy;
  const onRail = (id: string) =>
    groups.some((group) => group.rows.some(({ entry }) => entry.id === id));
  const moreHere = more.some((entry) => entry.to === here);
  const company = useCompanyLook();
  const { count: waiting } = useForYou();
  const listId = useId();
  // More's list opens where the person is, and follows them from page to page.
  useLayoutEffect(() => {
    if (expanded)
      list.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
  }, [expanded, here]);
  const waitingInMore = more.some((entry) => entry.id === "waiting") ? waiting : 0;
  const tip = (name: string) => (iconOnly ? name : undefined);
  const { label, icon } = useRailEntry();
  const gap = iconOnly ? "gap-1" : "gap-px";
  const counted = (entry: RailEntry | null, count: number) => (
    <>
      <span className="relative flex-none">
        {entry ? (
          icon(entry, RAIL_ICON)
        ) : (
          <Ellipsis className={RAIL_ICON} strokeWidth={1.8} aria-hidden />
        )}
        {iconOnly ? <RailCount count={count} corner aria-hidden={false} /> : null}
      </span>
      <span className={railName(at, "min-w-0 flex-1 truncate")}>
        {entry ? label(entry) : t("shell.rail.more")}
      </span>
      {iconOnly ? null : <RailCount count={count} aria-hidden={false} />}
    </>
  );

  /** A row's link, with the open app's pages under it: the same on the rail and in More's list. */
  const link = (entry: RailEntry, inMore = false) => {
    const lit = here === entry.to;
    const count = entry.id === "waiting" ? waiting : 0;
    const each = entry.kind === "app" ? entry.app : null;
    const to = entry.to;
    const mark = (at: string) => (inMore ? { "data-rail-more": at } : { "data-rail-link": at });
    return each ? (
      <>
        <Link
          to="/apps/$app"
          params={{ app: each.name }}
          activeOptions={RAIL_LINK_ACTIVE}
          {...mark(to)}
          // On one of its pages the app stays the place, and the page is the current one.
          aria-current={lit ? (subHere ? "true" : "page") : undefined}
          title={tip(each.title)}
          className={cn(railItem(at), lit && railCurrent)}
        >
          <AppIcon mask={each.iconMask} className={RAIL_ICON} />
          <span className={railName(at, "min-w-0 flex-1 truncate")}>{each.title}</span>
        </Link>
        {each.name === open && each.pages.length > 0 ? (
          <div
            role="group"
            aria-label={each.title}
            data-rail-app-pages={each.name}
            className="flex flex-none flex-col gap-px"
          >
            {each.pages.map((sub) => (
              <Link
                key={sub.path}
                to="/apps/$app/$"
                params={{ app: each.name, _splat: sub.path }}
                activeOptions={RAIL_LINK_ACTIVE}
                {...mark(`${to}/${sub.path}`)}
                aria-current={subHere === sub.path ? "page" : undefined}
                className={cn(railSubItem(at), subHere === sub.path && railSubCurrent)}
              >
                <span className="min-w-0 flex-1 truncate">{sub.title}</span>
              </Link>
            ))}
          </div>
        ) : null}
      </>
    ) : (
      <Link
        to={entry.kind === "page" ? entry.to : "/company/views"}
        search={entry.kind === "view" ? { view: entry.view.name } : undefined}
        activeOptions={RAIL_LINK_ACTIVE}
        {...mark(to)}
        aria-label={iconOnly && !count ? label(entry) : undefined}
        aria-description={count > 0 ? t("shell.badge.waiting", { count }) : undefined}
        aria-current={lit ? "page" : undefined}
        title={tip(label(entry))}
        className={cn(railItem(at), lit && railCurrent)}
      >
        {counted(entry, count)}
      </Link>
    );
  };

  return (
    <RailFolded value={iconOnly}>
      <nav
        id={drawer ? undefined : RAIL_ID}
        data-rail
        data-folded={iconOnly ? "" : undefined}
        data-company-colour={company ? (company.colour ?? String(company.hue)) : undefined}
        aria-label={t("shell.rail.label")}
        className={cn(
          // A window too short for the whole rail scrolls it.
          "scheme-dark flex flex-none flex-col overflow-x-hidden overflow-y-auto text-ink [scrollbar-width:none]",
          drawer
            ? "h-full w-full px-3 pt-4 pb-6"
            : // The frame's first row lies over the top; the workspace starts its focus ring's width below.
              "w-(--ng-rail-w) scroll-pt-(--ng-nav-h) pt-[calc(var(--ng-nav-h)_+_0.25rem)] pb-3.5",
          !drawer && (iconOnly ? "px-1.5" : "px-2.5"),
        )}
      >
        {history ? <HistoryButtons folded /> : null}
        <CompanyHead drawer={drawer} />
        <Divider className="my-2" />
        {/* A phone's page bar has its own search. */}
        {drawer ? null : <PaletteButton size="rail" />}
        <MenuDrag
          onActive={setDragging}
          onMove={(moved, place) => {
            setMoreOpen(false);
            const next = dropOnMenu(layout, moved, place);
            if (state && next !== layout) changes.save(state.revision, [...next]);
          }}
        >
          <div
            ref={pages}
            data-rail-pages
            data-rail-room=""
            // The pages take the height the rail has left, which says how many of them fit; a page
            // without room moves to More. Beside More's open list they keep their own height first.
            className={cn(
              "flex flex-col",
              // Folded, the circles stand apart so a count never touches the next one.
              gap,
              "min-h-9.5 grow pointer-coarse:min-h-11",
              expanded ? "basis-auto" : "basis-0",
              (expanded || drawer) && SCROLLS,
            )}
          >
            <div className="relative flex flex-none flex-col">
              <Link
                to={lastChat?.to ?? "/"}
                params={lastChat?.params}
                search={lastChat?.search}
                activeOptions={RAIL_LINK_ACTIVE}
                data-rail-link="chats"
                aria-current={chats ? "page" : undefined}
                title={tip(t("shell.rail.chats"))}
                className={cn(railItem(at), chats && railCurrent)}
              >
                <span className="relative flex-none">
                  <MessagesSquare className={RAIL_ICON} strokeWidth={1.8} aria-hidden />
                  {/* What waits for the person is For you's count, so Chats marks only unread. */}
                  {iconOnly ? <ChatsCount corner /> : null}
                </span>
                <span className={railName(at)}>{t("shell.rail.chats")}</span>
                {iconOnly ? null : <ChatsCount />}
                <ChatsBadgeWords waiting={false} />
              </Link>
              <FirstDrop id="chats" group={0} before={layout[0]?.items[0] ?? null} />
            </div>
            {groups.map(({ index, title, rows }, place) => (
              <div key={index} className={cn("relative flex flex-none flex-col", gap)}>
                {title ? (
                  <GroupLabel
                    index={index}
                    title={title}
                    at={at}
                    still={still}
                    first={rows[0]?.entry.id ?? null}
                  />
                ) : null}
                {rows.map(({ entry, next }, row) => {
                  return (
                    <PageRow
                      key={entry.id}
                      id={entry.id}
                      group={index}
                      next={next}
                      still={still}
                      // On a full rail a page from More would land past the last row, back in More.
                      only={
                        full && place === groups.length - 1 && row === rows.length - 1
                          ? onRail
                          : undefined
                      }
                    >
                      {link(entry)}
                    </PageRow>
                  );
                })}
                <GroupDrops index={index} />
              </div>
            ))}
          </div>
          {drawer ? (
            <Divider className="my-2" />
          ) : expanded ? (
            <Divider data-rail-room="" className="my-2" />
          ) : null}
          <div className={cn("flex flex-none flex-col", iconOnly ? "gap-1" : "gap-px")}>
            <SecurityUpdateRow place={at} />
            {drawer ? null : <UpdateButton size="rail" />}
            <PausedRow place={at} />
            <ConnectionRow place={at} />
          </div>
          {expanded ? (
            <MoreList
              ref={list}
              id={listId}
              takes={onRail}
              className={cn(SCROLLS, more.length > 3 ? "min-h-[min(12rem,30dvh)]" : "min-h-fit")}
            >
              {moreSections(more).map(({ id, entries }) => (
                <div
                  key={id}
                  role="group"
                  aria-labelledby={`${listId}-${id}`}
                  data-more-section={id}
                  className="flex flex-none flex-col gap-px"
                >
                  <span id={`${listId}-${id}`} className={railLabel(at)}>
                    {t(MORE_TITLES[id])}
                  </span>
                  {entries.map((entry) => (
                    <DragRow key={entry.id} id={entry.id} still={still}>
                      {link(entry, true)}
                    </DragRow>
                  ))}
                </div>
              ))}
              <button
                type="button"
                data-action="edit-menu"
                onClick={() => {
                  if (drawer) setMenuOpen(false);
                  editMenu();
                }}
                className={railItem(at, "text-ink-2")}
              >
                <ListTree className={RAIL_ICON} strokeWidth={1.8} aria-hidden />
                <span className={railName(at)}>{t("menuEditor.title")}</span>
              </button>
            </MoreList>
          ) : null}
          <div className={cn("mt-px flex flex-none flex-col", iconOnly ? "mt-1 gap-1" : "gap-px")}>
            <MoreRow takes={onRail}>
              {iconOnly ? (
                <MoreMenu
                  more={more}
                  current={here}
                  page={subHere}
                  waiting={waitingInMore}
                  open={moreOpen}
                  onOpenChange={setMoreOpen}
                  still={still}
                  dragging={dragging}
                  onEdit={editMenu}
                  trigger={{
                    "data-menu": "rail-more",
                    title: tip(t("shell.rail.more")),
                    className: cn(railItem(at), moreHere && railCurrent),
                    children: counted(null, waitingInMore),
                  }}
                />
              ) : (
                <button
                  type="button"
                  data-menu="rail-more"
                  aria-expanded={expanded}
                  aria-controls={expanded ? listId : undefined}
                  onClick={() => setListOpen(!listOpen)}
                  // Open, the list marks the page itself.
                  className={cn(railItem(at), moreHere && !expanded && railCurrent)}
                >
                  {counted(null, expanded ? 0 : waitingInMore)}
                  <ChevronUp
                    aria-hidden
                    strokeWidth={1.8}
                    className={cn(
                      "size-4 flex-none text-ink/60 transition-transform duration-150 motion-reduce:transition-none",
                      expanded && "rotate-180",
                    )}
                  />
                </button>
              )}
            </MoreRow>
            {/* People and help live in Settings, so it stays lit on the people page. */}
            <Link
              to="/settings"
              activeOptions={RAIL_LINK_ACTIVE}
              aria-current={settings ? "page" : undefined}
              title={tip(t("shell.settings"))}
              className={cn(railItem(at), settings && railCurrent)}
            >
              <Settings className={RAIL_ICON} strokeWidth={1.8} aria-hidden />
              <span className={railName(at)}>{t("shell.settings")}</span>
            </Link>
          </div>
        </MenuDrag>
      </nav>
    </RailFolded>
  );
}

// A list that scrolls between the rail's fixed rows, as wide as the rail so no outline is cut off.
const SCROLLS =
  "-mx-2.5 -mt-1 overflow-x-hidden overflow-y-auto overscroll-contain px-2.5 pt-1 [scrollbar-width:thin]";

// A held finger drags a row, so the browser's own menu for a held link stays away.
const DRAGGED = "flex-none select-none [-webkit-touch-callout:none]";

/** What a drag takes: a page's link with the open app's pages under it. */
function DragRow({
  id,
  still,
  ...props
}: {
  id: string;
  still: boolean;
  children: ReactNode;
  "data-rail-item"?: string;
}) {
  const drag = usePageDrag<HTMLDivElement>(id, still);
  return (
    <div
      ref={drag.ref}
      onClickCapture={drag.onClickCapture}
      className={cn("flex flex-col gap-px rounded-3xl", DRAGGED, drag.isDragging && MENU_LIFTED)}
      {...props}
    />
  );
}

/** A page's row on the rail, with the places before and after it. */
function PageRow({
  id,
  group,
  next,
  still,
  only,
  children,
}: {
  id: string;
  group: number;
  next: string | null;
  still: boolean;
  only?: (page: string) => boolean;
  children: ReactNode;
}) {
  return (
    <div className="relative flex flex-none flex-col">
      <DragRow id={id} still={still} data-rail-item={id}>
        {children}
      </DragRow>
      <PageDrops id={id} group={group} next={next} only={only} />
    </div>
  );
}

/** A group's label over its rows, which drags the group; a page dropped on it comes first in it. */
function GroupLabel({
  index,
  title,
  at,
  still,
  first,
}: {
  index: number;
  title: string;
  at: RailPlace;
  still: boolean;
  first: string | null;
}) {
  const drag = useGroupDrag<HTMLSpanElement>(index, { disabled: still });
  return (
    <span className="relative flex flex-none flex-col">
      <span
        ref={drag.ref}
        data-rail-group={index}
        className={cn(
          railLabel(at),
          DRAGGED,
          !still && "cursor-grab",
          drag.isDragging && [MENU_LIFTED, "rounded-full"],
        )}
      >
        <span className="truncate">{title}</span>
      </span>
      <FirstDrop id={`label:${index}`} group={index} before={first} />
    </span>
  );
}

/** More's row, which takes a page off the rail. */
function MoreRow({ takes, children }: { takes: (id: string) => boolean; children: ReactNode }) {
  const { ref, over } = usePagePlace("more", takes);
  return (
    <div
      ref={ref}
      className={cn(
        "flex flex-none flex-col rounded-full",
        over && "bg-fill-2 ring-2 ring-focus-ring ring-inset",
      )}
    >
      {children}
    </div>
  );
}

/** More's open list over its row, a place that takes a page off the rail like the row itself. */
function MoreList({
  ref,
  id,
  takes,
  className,
  children,
}: {
  ref: RefObject<HTMLDivElement | null>;
  id: string;
  takes: (id: string) => boolean;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const place = usePagePlace("more", takes, "more-list");
  const drop = place.ref;
  const both = useCallback(
    (element: HTMLDivElement | null) => {
      ref.current = element;
      drop(element);
    },
    [ref, drop],
  );
  return (
    <div
      ref={both}
      id={id}
      role="group"
      aria-label={t("shell.rail.more")}
      data-more-list
      data-rail-room=""
      className={cn(
        // It gives way before the pages do, down to its own least height.
        "flex shrink-[99999] flex-col gap-px motion-safe:animate-fade",
        className,
        place.over && "bg-fill-2",
      )}
    >
      {children}
    </div>
  );
}

/**
 * How many rows fit under Chats with More's list closed. Open, the list and its hairline take their
 * height from the pages, so all that is marked `data-rail-room` counts together. Text size sets the
 * height of every row.
 */
function useRowsThatFit(list: RefObject<HTMLElement | null>, expanded: boolean): number {
  const [fit, setFit] = useState(0);
  const measure = useCallback(() => {
    const element = list.current;
    const row = element?.firstElementChild?.getBoundingClientRect().height ?? 0;
    // Hidden under 900 px, the rail has nothing to measure.
    if (!element || row === 0) return;
    const gap = Number.parseFloat(getComputedStyle(element).rowGap) || 0;
    const height = roomOf(element).reduce((sum, part) => sum + outerHeight(part), 0);
    // Half a pixel of slack, so a row that rounding leaves a fraction short still counts.
    const slots = Math.floor((height + gap + 0.5) / (row + gap));
    setFit(Math.max(0, slots - 1));
  }, [list]);
  // After every render as well as on a resize: the rail opening on a page changes the room in the
  // same commit, and the observer alone would move More a frame later, under a pointer on its way.
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const observer = new ResizeObserver(measure);
    for (const part of roomOf(element)) observer.observe(part);
    return () => observer.disconnect();
  }, [list, expanded, measure]);
  return fit;
}

/** The parts of the rail that share the pages' height. */
const roomOf = (pages: HTMLElement) => [
  ...(pages.parentElement?.querySelectorAll<HTMLElement>(":scope > [data-rail-room]") ?? []),
];

/** An element's height with its margins, which a scrolling list's are negative. */
function outerHeight(element: HTMLElement): number {
  const { marginTop, marginBottom } = getComputedStyle(element);
  return (
    element.getBoundingClientRect().height +
    Number.parseFloat(marginTop) +
    Number.parseFloat(marginBottom)
  );
}

type ChatPlace =
  | { to: "/bots/$botId"; params: { botId: string }; search: { topic?: string; with?: string } }
  | { to: "/groups/$groupId"; params: { groupId: string }; search: Record<string, never> };

/**
 * The chat open last in this tab, so Chats returns to it from another page; once its Bot or group
 * is deleted, Chats goes home instead.
 */
function useLastChat(path: string): ChatPlace | null {
  const { roster, groups } = useShell();
  const search = useRouterState({ select: (state) => state.location.search });
  const last = useRef<ChatPlace | null>(null);
  const bot = /^\/bots\/([^/]+)$/.exec(path);
  const group = /^\/groups\/([^/]+)$/.exec(path);
  const topic = typeof search.topic === "string" ? search.topic : undefined;
  const beside = typeof search.with === "string" ? search.with : undefined;
  const place = useMemo((): ChatPlace | null => {
    if (bot?.[1] && bot[1] !== "new")
      return {
        to: "/bots/$botId",
        params: { botId: decodeURIComponent(bot[1]) },
        search: { ...(topic ? { topic } : {}), ...(beside ? { with: beside } : {}) },
      };
    if (group?.[1] && group[1] !== "new")
      return {
        to: "/groups/$groupId",
        params: { groupId: decodeURIComponent(group[1]) },
        search: {},
      };
    return null;
  }, [bot?.[1], group?.[1], topic, beside]);
  useEffect(() => {
    if (place) last.current = place;
  }, [place]);
  if (place) return place;
  const before = last.current;
  if (before?.to === "/groups/$groupId")
    return groups.status === "ready" &&
      !groups.groups.some((group) => group.id === before.params.groupId)
      ? null
      : before;
  if (before?.to === "/bots/$botId")
    return roster.status === "ready" && !roster.rows.some((row) => row.id === before.params.botId)
      ? null
      : before;
  return null;
}

/** A drop shorter than this is over before a person could act on it. */
const LOST_AFTER_MS = 3_000;

/**
 * Over More while the server cannot be reached, whether the network or the server went: the page
 * still shows what it last heard and connects again by itself. Nothing while the connection stands.
 */
function ConnectionRow({ place }: { place: RailPlace }) {
  const { t } = useTranslation();
  const { roster } = useShell();
  const offline = roster.status === "offline";
  const gone = offline || (roster.status === "unreachable" && !roster.connected);
  const [lost, setLost] = useState(false);
  useEffect(() => {
    if (!gone) return setLost(false);
    const timer = setTimeout(() => setLost(true), LOST_AFTER_MS);
    return () => clearTimeout(timer);
  }, [gone]);
  return (
    <div role="status" className="flex flex-col empty:hidden">
      {lost ? (
        <div
          data-connection={offline ? "offline" : "lost"}
          title={t(offline ? "shell.rail.offlineHint" : "shell.rail.lostHint")}
          className={railItem(place, "hover:bg-transparent hover:text-ink/78")}
        >
          <CloudOff className={cn(RAIL_ICON, "text-warning")} strokeWidth={1.8} aria-hidden />
          <span className={railName(place)}>
            {t(offline ? "shell.rail.offline" : "shell.rail.lost")}
          </span>
        </div>
      ) : null}
    </div>
  );
}

/**
 * While the company is paused, "Work paused" at the foot with the pause in the warning colour;
 * it opens the Budget page, whose notice resumes.
 */
function PausedRow({ place }: { place: RailPlace }) {
  const { t } = useTranslation();
  const budget = useQuery({
    ...orpc.budget.state.queryOptions(),
    staleTime: 60_000,
    meta: { ownErrorState: true },
  });
  if (!budget.data?.paused) return null;
  return (
    <Link
      to="/company/budget"
      activeOptions={RAIL_LINK_ACTIVE}
      data-rail-link="paused"
      title={place === "folded" ? t("company.pause.rail") : undefined}
      className={railItem(place)}
    >
      <CirclePause className={cn(RAIL_ICON, "text-warning")} strokeWidth={1.8} aria-hidden />
      <span className={railName(place)}>{t("company.pause.rail")}</span>
    </Link>
  );
}
