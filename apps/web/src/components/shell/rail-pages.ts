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
  /** Only the page itself is on it, not the pages under it. */
  exact?: boolean;
};

const byId: Record<MenuPage, RailPage> = {
  waiting: { to: "/waiting", icon: Inbox, label: "shell.forYou.title" },
  bots: { to: "/bots", icon: LayoutGrid, label: "roster.allBots", exact: true },
  board: { to: "/board", icon: SquareKanban, label: "shell.board" },
  routines: { to: "/routines", icon: CalendarClock, label: "shell.rail.routines" },
  files: { to: "/files", icon: FolderOpen, label: "shell.files" },
  workspace: { to: "/company", icon: PanelsTopLeft, label: "shell.company" },
  decisions: { to: "/company/decisions", icon: Gavel, label: "company.decisions.title" },
  goals: { to: "/company/goals", icon: Goal, label: "company.goals.title" },
  organization: { to: "/company/organization", icon: Network, label: "company.organization.title" },
  reports: { to: "/company/reports", icon: NotebookText, label: "company.reports.title" },
  budget: { to: "/company/budget", icon: ChartPie, label: "company.budget.title" },
  policy: { to: "/company/policy", icon: ScrollText, label: "company.policy.title" },
  rules: { to: "/company/rules", icon: NotebookPen, label: "rules.title" },
  memory: { to: "/company/memory", icon: BookOpen, label: "memory.company.title" },
  views: { to: "/company/views", icon: PanelTop, label: "views.title" },
  apps: { to: "/company/apps", icon: Shapes, label: "apps.title" },
  plan: { to: "/company/plan", icon: ClipboardList, label: "plan.title" },
  templates: { to: "/company/templates", icon: GalleryVerticalEnd, label: "plan.templates.title" },
  usage: { to: "/company/usage", icon: Gauge, label: "company.usage.title" },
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
  | { kind: "page"; id: string; to: RailPage["to"]; label: string; icon: LucideIcon }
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

/** The items a person pinned, in order. Never strand a group label or separate an app from its pages. */
export function railLayout(
  entries: readonly RailEntry[],
  layout: MenuLayout,
  room: number,
  open: string | null,
  folded: boolean,
) {
  const rest = new Map(entries.map((entry) => [entry.id, entry]));
  const rows: { title: string | null; entry: RailEntry }[] = [];
  for (const group of layout) {
    let title = folded ? null : group.title;
    for (const id of group.items) {
      const entry = rest.get(id);
      if (!entry) continue;
      const pages = entry.kind === "app" && open === entry.app.name ? entry.app.pages.length : 0;
      const cost = 1 + pages + (title ? 1 : 0);
      if (room < cost) {
        room = 0;
        break;
      }
      room -= cost;
      rows.push({ title, entry });
      rest.delete(id);
      title = null;
    }
  }
  const more = [...rest.values()];
  return { rows, more };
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
