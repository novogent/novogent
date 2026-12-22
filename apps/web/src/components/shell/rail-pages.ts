import type { AppSummary } from "@novogent/api/schemas/apps";
import { MENU_PAGES, type MenuPage, type MenuLayout } from "@novogent/api/schemas/menu";
import type { ViewSummary } from "@novogent/api/schemas/views";
import {
  PanelsTopLeft,
  BookOpen,
  ClipboardList,
  PanelTop,
  Shapes,
  GalleryVerticalEnd,
  Gauge,
  CalendarClock,
  ChartPie,
  FolderOpen,
  Gavel,
  Goal,
  Inbox,
  LayoutGrid,
  Network,
  NotebookPen,
  NotebookText,
  ScrollText,
  SquareKanban,
  type LucideIcon,
} from "lucide-react";

/** What a page is for, in the order More lists them. */
const PAGE_SECTIONS = ["daily", "manage", "guide", "build"] as const;
type PageSection = (typeof PAGE_SECTIONS)[number];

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
    | "/company/policy"
    | "/company/rules"
    | "/company/memory"
    | "/company/views"
    | "/company/apps"
    | "/company/plan"
    | "/company/templates"
    | "/company/usage";
  icon: LucideIcon;
  label: string;
  section: PageSection;
  /** Only the page itself is on it, not the pages under it. */
  exact?: boolean;
};

const byId: Record<MenuPage, RailPage> = {
  waiting: { to: "/waiting", section: "daily", icon: Inbox, label: "shell.forYou.title" },
  bots: { to: "/bots", section: "daily", icon: LayoutGrid, label: "roster.allBots", exact: true },
  board: { to: "/board", section: "daily", icon: SquareKanban, label: "shell.board" },
  routines: {
    to: "/routines",
    section: "daily",
    icon: CalendarClock,
    label: "shell.rail.routines",
  },
  files: { to: "/files", section: "daily", icon: FolderOpen, label: "shell.files" },
  workspace: { to: "/company", section: "daily", icon: PanelsTopLeft, label: "shell.company" },
  decisions: {
    to: "/company/decisions",
    section: "manage",
    icon: Gavel,
    label: "company.decisions.title",
  },
  goals: { to: "/company/goals", section: "manage", icon: Goal, label: "company.goals.title" },
  organization: {
    to: "/company/organization",
    section: "manage",
    icon: Network,
    label: "company.organization.title",
  },
  reports: {
    to: "/company/reports",
    section: "manage",
    icon: NotebookText,
    label: "company.reports.title",
  },
  budget: {
    to: "/company/budget",
    section: "manage",
    icon: ChartPie,
    label: "company.budget.title",
  },
  policy: {
    to: "/company/policy",
    section: "guide",
    icon: ScrollText,
    label: "company.policy.title",
  },
  rules: { to: "/company/rules", section: "guide", icon: NotebookPen, label: "rules.title" },
  memory: {
    to: "/company/memory",
    section: "guide",
    icon: BookOpen,
    label: "memory.company.title",
  },
  views: { to: "/company/views", section: "build", icon: PanelTop, label: "views.title" },
  apps: { to: "/company/apps", section: "build", icon: Shapes, label: "apps.title" },
  plan: { to: "/company/plan", section: "build", icon: ClipboardList, label: "plan.title" },
  templates: {
    to: "/company/templates",
    section: "build",
    icon: GalleryVerticalEnd,
    label: "plan.templates.title",
  },
  usage: { to: "/company/usage", section: "manage", icon: Gauge, label: "company.usage.title" },
};
const RAIL_PAGES = MENU_PAGES.map((id) => ({ ...byId[id], id }));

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

type RailView = Pick<ViewSummary, "name" | "title">;
export type RailEntry =
  | ({ kind: "page"; id: string } & RailPage)
  | { kind: "app"; id: string; to: string; app: RailApp }
  | { kind: "view"; id: string; to: string; view: RailView };

export const viewPath = (name: string) => `/company/views?view=${name}`;

export function railEntries(apps: readonly RailApp[], views: readonly RailView[]): RailEntry[] {
  return [
    ...RAIL_PAGES.map((page) => ({ kind: "page" as const, ...page })),
    ...apps.map((app) => ({
      kind: "app" as const,
      id: `app:${app.name}`,
      to: railAppPath(app),
      app,
    })),
    ...views.map((view) => ({
      kind: "view" as const,
      id: `view:${view.name}`,
      to: viewPath(view.name),
      view,
    })),
  ];
}

/** A page on the rail and the one after it in its group, on the rail or not. */
type RailRow = { entry: RailEntry; next: string | null };
/** A group's rows on the rail, with its place in the layout. */
export type RailGroup = { index: number; title: string | null; rows: RailRow[] };

/**
 * The items a person pinned, in order, by group. Never strand a group label or separate an app from
 * its pages. `full` says that no other row fits.
 */
export function railLayout(
  entries: readonly RailEntry[],
  layout: MenuLayout,
  room: number,
  open: string | null,
  folded: boolean,
) {
  const rest = new Map(entries.map((entry) => [entry.id, entry]));
  const groups: RailGroup[] = [];
  for (const [index, group] of layout.entries()) {
    const title = folded ? null : group.title;
    const rows: RailRow[] = [];
    for (const [at, id] of group.items.entries()) {
      const entry = rest.get(id);
      if (!entry) continue;
      const pages = entry.kind === "app" && open === entry.app.name ? entry.app.pages.length : 0;
      const cost = 1 + pages + (title && rows.length === 0 ? 1 : 0);
      if (room < cost) {
        room = 0;
        break;
      }
      room -= cost;
      rows.push({ entry, next: group.items[at + 1] ?? null });
      rest.delete(id);
    }
    if (rows.length > 0) groups.push({ index, title, rows });
  }
  const more = [...rest.values()];
  return { groups, more, full: room < 1 };
}

/** A titled part of More: pages of one purpose, the apps or the views. */
export type MoreSection = { id: PageSection | "apps" | "views"; entries: RailEntry[] };

/** The words over each part of More. */
export const MORE_TITLES: Record<MoreSection["id"], string> = {
  daily: "shell.rail.sections.daily",
  manage: "shell.rail.sections.manage",
  guide: "shell.rail.sections.guide",
  build: "shell.rail.sections.build",
  apps: "shell.rail.apps",
  views: "views.title",
};

/** More's entries by what they are for. */
export function moreSections(more: readonly RailEntry[]): MoreSection[] {
  return [
    ...PAGE_SECTIONS.map((id) => ({
      id,
      entries: more.filter((entry) => entry.kind === "page" && entry.section === id),
    })),
    { id: "apps" as const, entries: more.filter((entry) => entry.kind === "app") },
    { id: "views" as const, entries: more.filter((entry) => entry.kind === "view") },
  ].filter((section) => section.entries.length > 0);
}

/** More up to this many rows stays one column. */
const ONE_COLUMN = 8;

/**
 * More's parts for the folded rail's menu, split in reading order into one column, or two of the most
 * even height once the list is long. `open` is the app whose pages stand under it.
 */
export function moreColumns(more: readonly RailEntry[], open: string | null): MoreSection[][] {
  const sections = moreSections(more);
  // A section is as tall as its rows and its title.
  const height = (part: readonly MoreSection[]) =>
    part
      .flatMap((section) => section.entries)
      .reduce(
        (sum, entry) =>
          sum + 1 + (entry.kind === "app" && entry.to === open ? entry.app.pages.length : 0),
        part.length,
      );
  if (sections.length < 2 || height(sections) - sections.length <= ONE_COLUMN) return [sections];
  let best = 1;
  const taller = (at: number) =>
    Math.max(height(sections.slice(0, at)), height(sections.slice(at)));
  for (let at = 2; at < sections.length; at++) if (taller(at) < taller(best)) best = at;
  return [sections.slice(0, best), sections.slice(best)];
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
