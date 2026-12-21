import type { AppSummary } from "@novogent/api/schemas/apps";
import {
  Building2,
  CalendarClock,
  ChartPie,
  FolderOpen,
  Gavel,
  Goal,
  Inbox,
  LayoutGrid,
  Network,
  NotebookText,
  ScrollText,
  SquareKanban,
  type LucideIcon,
} from "lucide-react";

/** A page the rail opens: a button while the rail has room for it, a row of More after that. */
export type RailPage = {
  to:
    | "/waiting"
    | "/bots"
    | "/board"
    | "/routines"
    | "/files"
    | "/company"
    | "/company/decisions"
    | "/company/goals"
    | "/company/organization"
    | "/company/reports"
    | "/company/budget"
    | "/company/policy";
  icon: LucideIcon;
  label: string;
  /** Only the page itself is on it, not the pages under it. */
  exact?: boolean;
};

/** In the rail's order; the ones a short window has no room for move to More from the end. */
export const RAIL_PAGES: readonly RailPage[] = [
  { to: "/waiting", icon: Inbox, label: "shell.forYou.title" },
  { to: "/bots", icon: LayoutGrid, label: "roster.allBots", exact: true },
  { to: "/board", icon: SquareKanban, label: "shell.board" },
  { to: "/routines", icon: CalendarClock, label: "shell.rail.routines" },
  { to: "/files", icon: FolderOpen, label: "shell.files" },
  { to: "/company", icon: Building2, label: "shell.company" },
  { to: "/company/decisions", icon: Gavel, label: "company.decisions.title" },
  { to: "/company/goals", icon: Goal, label: "company.goals.title" },
  { to: "/company/organization", icon: Network, label: "company.organization.title" },
  { to: "/company/reports", icon: NotebookText, label: "company.reports.title" },
  { to: "/company/budget", icon: ChartPie, label: "company.budget.title" },
  { to: "/company/policy", icon: ScrollText, label: "company.policy.title" },
];

/**
 * Whether a path is a page the rail opens itself (one of its pages, a company app's, or Settings at
 * its foot) rather than one under them: where the rail lights its place, a wide page needs no Back.
 */
export function isRailTop(path: string): boolean {
  const at = path.replace(/\/+$/, "") || "/";
  return at === "/settings" || railAppAt(at) !== null || RAIL_PAGES.some((page) => page.to === at);
}

/**
 * The company app a path opens (ADR-028), by its name, and the page of it, `""` for its home; the
 * rail lists the apps in their section and the open app's pages under its row.
 */
export function railAppAt(path: string): { name: string; page: string } | null {
  const found = /^\/apps\/([^/]+)(?:\/(.*))?$/.exec(path);
  return found?.[1] ? { name: found[1], page: (found[2] ?? "").replace(/\/+$/, "") } : null;
}

/** A company app as the rail shows it. */
export type RailApp = Pick<AppSummary, "name" | "title" | "iconMask" | "pages">;

/** The path a company app opens at, which also names it on the rail. */
export const railAppPath = (app: Pick<RailApp, "name">) => `/apps/${app.name}`;

/**
 * The listed page of an app that `page` is on: of those it falls under, the one with the longest
 * path, so `orders/42` lights Orders; null for its home or a page the app does not list.
 */
export function railAppPage(pages: RailApp["pages"], page: string): string | null {
  let found: string | null = null;
  for (const each of pages) {
    const on = page === each.path || page.startsWith(`${each.path}/`);
    if (on && (found === null || each.path.length > found.length)) found = each.path;
  }
  return found;
}

/** What the rail shows after Chats, and what its More holds. */
export interface RailLayout {
  pages: readonly RailPage[];
  /** The apps in the rail's Apps section, after its pages and More. */
  apps: readonly RailApp[];
  more: { pages: readonly RailPage[]; apps: readonly RailApp[] };
}

/** The pages the rail keeps ahead of the company's apps when room runs short: up to Files. */
const KEPT_FIRST = RAIL_PAGES.findIndex((page) => page.to === "/files") + 1;

/** The rows an app takes: its own, and its pages' while it is `open`. */
const appRows = (app: RailApp, open: string | null) =>
  1 + (app.name === open ? app.pages.length : 0);

/**
 * The rows every page and app take after Chats; the Apps section's label takes one, and the pages
 * of the `open` app one each.
 */
export const railRows = (apps: readonly RailApp[], open: string | null) =>
  RAIL_PAGES.length +
  (apps.length > 0 ? 1 + apps.reduce((rows, app) => rows + appRows(app, open), 0) : 0);

/**
 * The rail in `room` rows after Chats, or whole with `room` null (the phone's menu): its pages,
 * then the company's apps in their own section, with the pages of the `open` app under its row.
 * Short of room it keeps the pages up to Files, then the apps under their label, then the
 * company's pages; the rest moves to More.
 */
export function railLayout(
  apps: readonly RailApp[],
  room: number | null,
  open: string | null,
): RailLayout {
  if (room === null || room >= railRows(apps, open))
    return { pages: RAIL_PAGES, apps, more: { pages: [], apps: [] } };
  const first = RAIL_PAGES.slice(0, Math.min(KEPT_FIRST, room));
  const left = room - first.length;
  // The label comes only with an app under it, and an app only with its pages.
  let shown = 0;
  let used = 0;
  for (const app of left >= 2 ? apps : []) {
    const rows = appRows(app, open);
    if (used + rows > left - 1) break;
    used += rows;
    shown += 1;
  }
  const rest = RAIL_PAGES.slice(KEPT_FIRST, KEPT_FIRST + left - (shown > 0 ? used + 1 : 0));
  const pages = [...first, ...rest];
  return {
    pages,
    apps: apps.slice(0, shown),
    more: {
      pages: RAIL_PAGES.filter((page) => !pages.includes(page)),
      apps: apps.slice(shown),
    },
  };
}

/**
 * The rail page a path is on: of those it falls under, the one with the longest address, so a
 * company page lights itself and not Company too.
 */
export function railPageAt(path: string): RailPage["to"] | null {
  let found: RailPage | null = null;
  for (const page of RAIL_PAGES) {
    const on = page.exact ? path === page.to : path === page.to || path.startsWith(`${page.to}/`);
    if (on && (!found || page.to.length > found.to.length)) found = page;
  }
  return found?.to ?? null;
}
