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
 * Whether a path is a page the rail opens itself (one of its pages, a company app, or Settings at
 * its foot) rather than one under them: where the rail lights its place, a wide page needs no Back.
 */
export function isRailTop(path: string): boolean {
  const at = path.replace(/\/+$/, "") || "/";
  return at === "/settings" || railAppAt(at) !== null || RAIL_PAGES.some((page) => page.to === at);
}

/** The company app a path opens (ADR-028), by its name; the rail lists the apps after Files. */
export function railAppAt(path: string): string | null {
  return /^\/apps\/([^/]+)\/?$/.exec(path)?.[1] ?? null;
}

/** A company app as the rail shows it. */
export type RailApp = Pick<AppSummary, "name" | "title" | "iconMask">;

/** A row of the rail or of its More: one of its pages, or a company app. */
export type RailEntry = { kind: "page"; page: RailPage } | { kind: "app"; app: RailApp };

/** The path a rail entry opens, which also names it. */
export const railEntryPath = (entry: RailEntry) =>
  entry.kind === "page" ? entry.page.to : `/apps/${entry.app.name}`;

/** The rail's rows: its pages in their order, with the company's apps after Files. */
export function railEntries(apps: readonly RailApp[]): RailEntry[] {
  const after = RAIL_PAGES.findIndex((page) => page.to === "/files") + 1;
  const page = (entry: RailPage): RailEntry => ({ kind: "page", page: entry });
  return [
    ...RAIL_PAGES.slice(0, after).map(page),
    ...apps.map((app): RailEntry => ({ kind: "app", app })),
    ...RAIL_PAGES.slice(after).map(page),
  ];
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
