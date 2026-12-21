import { useTranslation } from "@novogent/i18n";
import { cn } from "@novogent/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link, useRouterState } from "@tanstack/react-router";
import {
  CirclePause,
  Ellipsis,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  ListFilter,
  PanelTop,
  Settings,
} from "lucide-react";
import {
  Fragment,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";

import { AppIcon } from "@/components/apps/app-icon";
import { useCompanyLook } from "@/components/company/appearance";
import { useMemberTitle } from "@/components/company/headcount";
import { deferPopup } from "@/components/deferred-popup";
import { useForYou } from "@/components/for-you/use-for-you";
import { PaletteButton } from "@/components/palette/button";
import { PersonMark } from "@/components/person-mark";
import { UpdateButton } from "@/components/update/button";
import { authClient } from "@/lib/auth-client";
import { useTitleBar } from "@/lib/title-bar";
import { orpc } from "@/utils/orpc";

import { useChatPage } from "./chat-page";
import { ChatsBadge, ChatsBadgeWords, CountPill } from "./chats-badge";
import { CompanyHead } from "./company-switcher";
import { FoldButton } from "./fold-button";
import { HistoryButtons, RAIL_CONTROL } from "./history-buttons";
import {
  RAIL_COUNT,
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
import {
  railAppAt,
  railAppPage,
  railAppPath,
  railLayout,
  railPageAt,
  viewPath,
  type RailEntry,
} from "./rail-pages";
import { useShell } from "./shell-context";
import { useRailMenu } from "./use-rail-menu";

const RAIL_ID = "page-rail";
const MenuEditor = lazy(async () => ({ default: (await import("./menu-editor")).MenuEditor }));

const MoreMenu = deferPopup("menu", () =>
  import("./rail-menus-popup").then((module) => module.MoreMenuPopup),
);
const AccountCard = deferPopup("dialog", () =>
  import("./account-popup").then((module) => module.AccountPopup),
);

/** The rail's hairline between its parts. */
function Divider({ className }: { className?: string }) {
  return <span aria-hidden className={cn("mx-2 block h-px flex-none bg-line", className)} />;
}

/**
 * The page rail on the frame's black in the dark palette in both themes. In the wide frame it is
 * 232 px: a top row with its fold button and back and forward at its end (the window's title bar
 * in the desktop app, where a Mac's window buttons sit at its start), the company with who works
 * there, Chats and the company's pages, as many as the window's height holds with More holding the
 * rest, and at its foot the desktop app's update while one waits, the company's pause while it
 * holds, this month's spend, search and commands, Settings and the person's account. `folded`, it
 * keeps the same rows as icons, each named by its tooltip. In the phone's menu (`place="drawer"`)
 * the same rail shows every pinned page, scrolling where the screen is short, without search, which the
 * phone's bars carry.
 */
export function Rail({
  place = "frame",
  folded = false,
  onFold,
}: {
  place?: "frame" | "drawer";
  folded?: boolean;
  onFold?: (folded: boolean) => void;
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
  const settings = /^\/settings(\/|$)/.test(path) || path === "/invitations";
  const pages = useRef<HTMLDivElement>(null);
  const open = iconOnly ? null : (app?.name ?? null);
  const current = menu.entries.find((entry) => entry.to === here);
  const subHere = app && current?.kind === "app" ? railAppPage(current.app.pages, app.page) : null;
  const fit = useRowsThatFit(pages);
  const { rows, more } = railLayout(
    menu.entries,
    menu.layout,
    drawer ? Infinity : fit,
    open,
    iconOnly,
  );
  const moreHere = more.some((entry) => entry.to === here);
  const company = useCompanyLook();
  const { count: waiting } = useForYou();
  const waitingInMore = more.some((entry) => entry.id === "waiting") ? waiting : 0;
  const tip = (name: string) => (iconOnly ? name : undefined);
  const label = (entry: RailEntry) =>
    entry.kind === "app"
      ? entry.app.title
      : entry.kind === "view"
        ? entry.view.title
        : t(entry.label);
  const icon = (entry: RailEntry, className?: string) => {
    if (entry.kind === "app") return <AppIcon mask={entry.app.iconMask} className={className} />;
    const Icon = entry.kind === "view" ? PanelTop : entry.icon;
    return <Icon className={className} strokeWidth={1.8} aria-hidden />;
  };
  const counted = (entry: RailEntry | null, count: number, lit: boolean) => (
    <>
      <span className="relative flex-none">
        {entry ? (
          icon(entry, RAIL_ICON)
        ) : (
          <Ellipsis className={RAIL_ICON} strokeWidth={1.8} aria-hidden />
        )}
        {iconOnly && count > 0 ? (
          <CountPill
            count={count}
            aria-hidden={false}
            className={cn(
              "absolute -end-2.5 -top-1.5 animate-pop ring-2 ring-frame",
              lit && "bg-accent text-accent-ink",
            )}
          />
        ) : null}
      </span>
      <span className={railName(at, "min-w-0 flex-1 truncate")}>
        {entry ? label(entry) : t("shell.rail.more")}
      </span>
      {!iconOnly && count > 0 ? (
        <span data-count className={RAIL_COUNT}>
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </>
  );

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
          drawer ? "h-full w-full px-3 pt-4 pb-6" : "px-2.5 pb-3.5",
          // Folded, still as wide as a Mac's window buttons reach in the desktop app.
          !drawer && (iconOnly ? "w-[max(4.25rem,var(--ng-titlebar-start))]" : "w-58"),
        )}
      >
        {drawer ? null : <RailTop folded={iconOnly} onFold={onFold} />}
        <CompanyHead drawer={drawer} />
        <Divider className="my-2" />
        <div
          ref={pages}
          data-rail-pages
          // The frame's pages take the height the rail has left, so it can tell how many of them
          // fit; a page without room moves to More, and More lights while it holds the page open.
          className={cn(
            "flex flex-col",
            // Folded, the circles stand apart so a lit one and a count never touch.
            iconOnly ? "gap-1" : "gap-px",
            drawer ? "flex-none" : "min-h-19.5 grow basis-0",
          )}
        >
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
              <ChatsBadge waiting={false} />
            </span>
            <span className={railName(at)}>{t("shell.rail.chats")}</span>
            <ChatsBadgeWords waiting={false} />
          </Link>
          {rows.map(({ title, entry }) => {
            const lit = here === entry.to;
            const count = entry.id === "waiting" ? waiting : 0;
            const each = entry.kind === "app" ? entry.app : null;
            const to = entry.to;
            return (
              <Fragment key={entry.id}>
                {title ? (
                  <span className={railLabel(at)}>
                    <span className="truncate">{title}</span>
                  </span>
                ) : null}
                {each ? (
                  <>
                    <Link
                      to="/apps/$app"
                      params={{ app: each.name }}
                      activeOptions={RAIL_LINK_ACTIVE}
                      data-rail-link={to}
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
                            data-rail-link={`${to}/${sub.path}`}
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
                    data-rail-link={entry.to}
                    aria-label={iconOnly && !count ? label(entry) : undefined}
                    aria-description={count > 0 ? t("shell.badge.waiting", { count }) : undefined}
                    aria-current={lit ? "page" : undefined}
                    title={tip(label(entry))}
                    className={cn(railItem(at), lit && railCurrent)}
                  >
                    {counted(entry, count, lit)}
                  </Link>
                )}
              </Fragment>
            );
          })}
          {more.length > 0 ? (
            <MoreMenu
              more={more}
              current={here}
              page={subHere}
              trigger={{
                "data-menu": "rail-more",
                title: tip(t("shell.rail.more")),
                className: cn(railItem(at), moreHere && railCurrent),
                children: counted(null, waitingInMore, moreHere),
              }}
            />
          ) : null}
        </div>
        {drawer ? <span className="min-h-4 flex-1" /> : null}
        {drawer ? <Divider className="mb-2" /> : null}
        <div className={cn("flex flex-none flex-col", iconOnly ? "gap-1" : "gap-px")}>
          {drawer ? null : <UpdateButton size="rail" />}
          <PausedRow place={at} />
          <SpendRing place={at} />
          {drawer ? null : <PaletteButton size="rail" />}
          <button
            type="button"
            className={railItem(at)}
            data-action="edit-menu"
            title={tip(t("menuEditor.title"))}
            onClick={menu.edit}
            disabled={menu.loading}
          >
            <ListFilter className={RAIL_ICON} strokeWidth={1.8} aria-hidden />
            <span className={railName(at)}>{t("menuEditor.title")}</span>
          </button>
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
          <AccountButton place={at} />
        </div>
      </nav>
      {menu.editor ? (
        <Suspense fallback={null}>
          <MenuEditor
            {...menu.editor}
            choices={menu.entries.map((entry) => ({
              id: entry.id,
              title: label(entry),
              icon: icon(entry, "size-4.5"),
            }))}
          />
        </Suspense>
      ) : null}
    </RailFolded>
  );
}

/**
 * The wide rail's top row, the window's title bar in the desktop app and at least as tall as its
 * buttons: the fold button at its start, after a Mac's window buttons, and back and forward at its
 * end. Folded, the fold button stands alone in the row, or under it where a Mac's window buttons
 * fill it, and back and forward follow as a smaller pair.
 */
function RailTop({ folded, onFold }: { folded: boolean; onFold?: (folded: boolean) => void }) {
  const { t } = useTranslation();
  const { overlay, leading } = useTitleBar();
  const row = cn(
    "flex h-13 min-h-(--ng-titlebar-h) flex-none items-center",
    overlay && "title-bar",
  );
  const fold = onFold ? (
    <FoldButton
      folded={folded}
      onFold={onFold}
      controls={RAIL_ID}
      shortcut="foldRail"
      labels={{ fold: t("shell.rail.fold"), unfold: t("shell.rail.unfold") }}
      icons={{ fold: PanelLeftClose, unfold: PanelLeftOpen }}
      className={cn(RAIL_CONTROL, "size-7.5")}
    />
  ) : null;
  if (!folded) {
    return (
      <div
        className={cn(
          row,
          "gap-2 pe-2",
          // The fold button starts where the window's buttons end; the rail's own inset is 0.625rem.
          leading ? "ps-[calc(var(--ng-titlebar-start)-0.625rem)]" : "ps-2",
        )}
      >
        {fold}
        <span className="flex-1" />
        <HistoryButtons />
      </div>
    );
  }
  return (
    <>
      <div className={cn(row, "justify-center")}>{leading ? null : fold}</div>
      {leading ? (
        <div className="flex h-9.5 flex-none items-center justify-center">{fold}</div>
      ) : null}
      <HistoryButtons folded />
    </>
  );
}

/** Reserve a row each for Chats and More. Text size sets the height of every row. */
function useRowsThatFit(list: RefObject<HTMLElement | null>): number {
  const [fit, setFit] = useState(0);
  const measure = useCallback(() => {
    const element = list.current;
    const row = element?.firstElementChild?.getBoundingClientRect().height ?? 0;
    // Hidden under 900 px, the rail has nothing to measure.
    if (!element || row === 0) return;
    const gap = Number.parseFloat(getComputedStyle(element).rowGap) || 0;
    // Half a pixel of slack, so a row that rounding leaves a fraction short still counts.
    const slots = Math.floor((element.getBoundingClientRect().height + gap + 0.5) / (row + gap));
    setFit(Math.max(0, slots - 2));
  }, [list]);
  // After every render as well as on a resize: the rail opening on a page changes the room in the
  // same commit, and the observer alone would move More a frame later, under a pointer on its way.
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [list, measure]);
  return fit;
}

type ChatPlace =
  | { to: "/bots/$botId"; params: { botId: string }; search: { topic?: string } }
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
  const place = useMemo((): ChatPlace | null => {
    if (bot?.[1] && bot[1] !== "new")
      return {
        to: "/bots/$botId",
        params: { botId: decodeURIComponent(bot[1]) },
        search: topic ? { topic } : {},
      };
    if (group?.[1] && group[1] !== "new")
      return {
        to: "/groups/$groupId",
        params: { groupId: decodeURIComponent(group[1]) },
        search: {},
      };
    return null;
  }, [bot?.[1], group?.[1], topic]);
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

/**
 * While the company is paused, "Work paused" over the spend with the pause in the warning colour;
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

/**
 * This month's spend against the company's budget as a ring, the amount beside it over the
 * budget; it opens the Budget page. The ring is lime, amber past the budget's warning and red at
 * its limit; without a company budget it stays empty and only the amount shows. Folded, the ring
 * stands alone and its tooltip says the amount.
 */
function SpendRing({ place }: { place: RailPlace }) {
  const { t, i18n } = useTranslation();
  const drawer = place === "drawer";
  const folded = place === "folded";
  const budget = useQuery({
    ...orpc.budget.state.queryOptions(),
    staleTime: 60_000,
    meta: { ownErrorState: true },
  });
  const language = i18n.resolvedLanguage ?? i18n.language;
  const money = useMemo(
    () => new Intl.NumberFormat(language, { style: "currency", currency: "USD" }),
    [language],
  );
  if (!budget.data) return null;
  const spent = budget.data.spent;
  const rule = budget.data.rules.find((each) => each.botId === null);
  const limit = rule ? rule.limitCents / 100 : null;
  const share = limit ? Math.min(1, spent / limit) : 0;
  const tone =
    limit && spent >= limit
      ? "text-danger"
      : rule && share * 100 >= rule.warnPercent
        ? "text-warning"
        : "text-highlight";
  const label = limit
    ? t("shell.rail.spentOf", { spent: money.format(spent), limit: money.format(limit) })
    : t("shell.rail.spent", { spent: money.format(spent) });
  const radius = 12;
  const around = 2 * Math.PI * radius;
  return (
    <Link
      to="/company/budget"
      activeOptions={RAIL_LINK_ACTIVE}
      data-rail-link="/company/budget"
      title={folded ? label : undefined}
      className={cn(
        "pressable flex flex-none items-center gap-3 rounded-xl hover:bg-fill-2",
        drawer
          ? "h-12 px-2"
          : folded
            ? "size-11.5 self-center justify-center rounded-full"
            : "h-11.5 px-2.5",
      )}
    >
      <svg
        viewBox="0 0 32 32"
        className={cn("flex-none -rotate-90", drawer ? "size-7" : "size-6")}
        aria-hidden
      >
        <circle cx="16" cy="16" r={radius} fill="none" strokeWidth="4" className="stroke-fill-3" />
        {limit ? (
          <circle
            cx="16"
            cy="16"
            r={radius}
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            stroke="currentColor"
            strokeDasharray={`${share * around} ${around}`}
            className={tone}
          />
        ) : null}
      </svg>
      {folded ? null : (
        <span aria-hidden className="min-w-0">
          <span
            className={cn(
              "block truncate font-heading font-medium tabular-nums",
              drawer ? "text-subhead leading-5" : "text-body leading-4.5",
            )}
          >
            {money.format(spent)}
          </span>
          <span className="block truncate text-caption text-ink/60 compact:text-footnote">
            {limit
              ? t("shell.rail.spendOf", { limit: money.format(limit) })
              : t("shell.rail.thisMonth")}
          </span>
        </span>
      )}
      <span className="sr-only">{label}</span>
    </Link>
  );
}

/**
 * The person's picture or initials with their name and what the company calls them; it opens their
 * account card. Folded, the picture stands alone and its tooltip names them.
 */
function AccountButton({ place }: { place: RailPlace }) {
  const { t } = useTranslation();
  const session = authClient.useSession();
  const user = session.data?.user;
  const name = user?.name || user?.email || "";
  const title = useMemberTitle(user?.id);
  const drawer = place === "drawer";
  const folded = place === "folded";
  return (
    <AccountCard
      name={user?.name ?? ""}
      email={user?.email ?? ""}
      picture={user?.image ?? null}
      trigger={{
        "data-menu": "rail-account",
        title: folded ? name : undefined,
        className: cn(
          "pressable flex w-full flex-none items-center rounded-xl text-start hover:bg-fill-2 data-popup-open:bg-fill-2",
          drawer ? "h-13 gap-3" : "h-12 gap-2.5",
          folded ? "size-12 self-center justify-center rounded-full" : "px-2",
        ),
        children: (
          <>
            <PersonMark
              name={name}
              picture={user?.image ?? null}
              className={cn(
                "flex-none bg-fill-3 text-caption font-medium text-ink compact:text-footnote",
                drawer ? "size-8" : "size-7.5",
              )}
            />
            <span className="sr-only">{t("shell.rail.accountNamed", { name })}</span>
            <span aria-hidden className={cn("flex min-w-0 flex-col", folded && "hidden")}>
              <span
                className={cn(
                  "truncate font-medium",
                  drawer ? "text-subhead leading-5" : "text-body leading-4.5",
                )}
              >
                {name}
              </span>
              {title ? (
                <span className="truncate text-caption text-ink/60 compact:text-footnote">
                  {title}
                </span>
              ) : null}
            </span>
          </>
        ),
      }}
    />
  );
}
