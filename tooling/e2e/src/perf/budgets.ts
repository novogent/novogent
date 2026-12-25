/**
 * Web performance budgets per surface and route family. The vital ceilings are
 * the Core Web Vitals "good" thresholds; the byte ceilings hold the first
 * measured production build. A ceiling changes only with a new measurement,
 * and only tightens unless the change records why it rises.
 */

import { CLSThresholds, INPThresholds, LCPThresholds } from "web-vitals";

/** Browser surfaces `pnpm perf` measures. The native and desktop apps have no web build. */
export type SurfaceId = "web";

export const surfaceIds: readonly SurfaceId[] = ["web"];

/** A limit and the criterion it is taken from, printed beside every breach. */
export interface Ceiling {
  readonly max: number;
  readonly unit: "ms" | "score" | "bytes";
  readonly criterion: string;
}

export interface VitalCeilings {
  /** Largest Contentful Paint of a warm open: the installed app, served by its service worker. */
  readonly lcp: Ceiling;
  /** Cumulative Layout Shift over the load window. */
  readonly cls: Ceiling;
  /**
   * Total Blocking Time over the load window. A navigation has no user input,
   * so INP cannot be measured in a lab run; TBT is its lab proxy.
   */
  readonly tbt: Ceiling;
}

/**
 * Lab conditions a surface is measured under. Field thresholds describe the
 * 75th percentile of real users, and Novogent is designed phone first, so the
 * web app is measured on a throttled phone profile.
 */
export interface Profile {
  readonly name: "mobile-slow-4g";
  readonly viewport: { readonly width: number; readonly height: number };
  readonly cpuSlowdown: number;
  readonly network?: {
    readonly latencyMs: number;
    readonly downloadKbps: number;
    readonly uploadKbps: number;
  };
}

export interface RouteFamily {
  readonly id: string;
  readonly description: string;
  /**
   * Route-tree destinations (`FileRoutesByTo` keys) this family covers: an
   * exact path, or a prefix ending in `/*` that matches every deeper path.
   */
  readonly routes: readonly string[];
  readonly session: "signed-in" | "signed-out";
  /** Concrete paths the live runner measures; the development Hermes holds the Bots they name. */
  readonly samples: readonly string[];
  /** Replaces the surface's vital ceilings for this family only. */
  readonly vitals?: Partial<VitalCeilings>;
  /**
   * Largest Contentful Paint of a first visit, with no service worker and empty caches. Required
   * when the family has samples; ADR-043 records why it is looser than the warm ceiling.
   */
  readonly coldLcp?: Ceiling;
  /** Replaces the surface's per-route JavaScript ceiling for this family only. */
  readonly routeJs?: Ceiling;
}

export interface SurfaceBudget {
  readonly id: SurfaceId;
  /** The application directory, relative to the repository root. */
  readonly app: string;
  /** The generated TanStack route tree the app's router is built from. */
  readonly routeTree: string;
  readonly profile: Profile;
  readonly vitals: VitalCeilings;
  /** Gzipped JavaScript the entry script loads before any route: what every first visit pays. */
  readonly shellJs: Ceiling;
  /** Gzipped JavaScript a route adds on top of the shell. */
  readonly routeJs: Ceiling;
  readonly families: readonly RouteFamily[];
}

const KB = 1024;

// Lighthouse's mobile preset as DevTools applies it (`mobileSlow4G` request
// latency and throughput, 4x CPU), so a run compares with a Lighthouse report.
const mobileSlow4g: Profile = {
  name: "mobile-slow-4g",
  viewport: { width: 390, height: 844 },
  cpuSlowdown: 4,
  network: { latencyMs: 562.5, downloadKbps: 1474.56, uploadKbps: 675 },
};

const coreVitals = (profile: Profile): VitalCeilings => ({
  lcp: {
    max: LCPThresholds[0]!,
    unit: "ms",
    criterion: `Core Web Vitals "good" LCP (75th percentile of page loads), measured on the ${profile.name} profile for a warm open from the installed app's service worker cache (ADR-043)`,
  },
  cls: {
    max: CLSThresholds[0]!,
    unit: "score",
    criterion: `Core Web Vitals "good" CLS (75th percentile of page loads), measured on the ${profile.name} profile`,
  },
  tbt: {
    max: INPThresholds[0]!,
    unit: "ms",
    criterion: `lab proxy for INP: Core Web Vitals "good" INP is 200 ms and Lighthouse rates TBT up to 200 ms as good; a navigation has no input, so INP itself is not measured (${profile.name} profile)`,
  },
});

/**
 * A ceiling at a weight measured on the 2026-12-01 build, rounded up to the next 10 KB. That build
 * loads the shell as one chunk with one language's catalog beside it, loads the signed-in frame's
 * menus, popovers and palette on first use, and groups only code routes share; ADR-043 records
 * the measurements. It only tightens.
 */
const measured = (kb: number, what: string): Ceiling => ({
  max: kb * KB,
  unit: "bytes",
  criterion: `${what}: measured on the 2026-12-01 build (vite build, gzip level 6) with one catalog and the frame's popups on first use; ADR-043 records it; it only tightens`,
});

/**
 * A first visit's LCP ceiling at the median measured on the 2026-12-01 build, rounded up to the next
 * 500 ms. No cold ceiling is invented in advance: a first visit downloads the shell over the slow
 * profile before anything paints (ADR-043), so the ceiling guards against getting slower and only
 * tightens.
 */
const firstVisit = (ms: number, measuredMs: number): Ceiling => ({
  max: ms,
  unit: "ms",
  criterion: `first visit with empty caches on the mobile-slow-4g profile: measured ${measuredMs} ms on the 2026-12-01 build, rounded up to the next 500 ms; looser than the warm ceiling as ADR-043 records; it only tightens`,
});

const web: SurfaceBudget = {
  id: "web",
  app: "apps/web",
  routeTree: "apps/web/src/routeTree.gen.ts",
  profile: mobileSlow4g,
  vitals: coreVitals(mobileSlow4g),
  shellJs: measured(200, "web shell with the heavier language catalog (measured 199.3 KB)"),
  routeJs: measured(
    210,
    "a signed-in route over the shell (measured up to 208.9 KB on /groups/$groupId)",
  ),
  families: [
    {
      id: "sign-in",
      description:
        "The signed-out entry: sign-in, the first account's sign-up and an invitation's sign-up",
      routes: ["/login"],
      session: "signed-out",
      samples: ["/login"],
      coldLcp: firstVisit(5500, 5112),
      routeJs: measured(80, "the sign-in page over the shell (measured 70.8 KB)"),
    },
    {
      id: "roster",
      description: "The Bot roster on the index route",
      routes: ["/"],
      session: "signed-in",
      samples: ["/"],
      coldLcp: firstVisit(8000, 7820),
    },
    {
      id: "chat",
      description: "A Bot's chat",
      routes: ["/bots/$botId"],
      session: "signed-in",
      samples: ["/bots/$botId"],
      coldLcp: firstVisit(8500, 8312),
      routeJs: measured(250, "a Bot's chat over the shell (measured 242.0 KB)"),
    },
    {
      id: "people",
      description: "The accounts, what each may do and the invitation links",
      routes: ["/people"],
      session: "signed-in",
      samples: ["/people"],
      coldLcp: firstVisit(7000, 6964),
    },
    {
      id: "bot-pages",
      description:
        "The Bot gallery, the Bot editor, a Bot brought in from a shared link and a Bot's own pages beside its chat",
      routes: ["/bots", "/bots/new", "/bots/from-link", "/bots/$botId/*"],
      session: "signed-in",
      samples: [],
      routeJs: measured(220, "a Bot page over the shell (measured up to 210.6 KB on about)"),
    },
    {
      id: "groups",
      description: "A group chat and making a group",
      routes: ["/groups/*"],
      session: "signed-in",
      samples: [],
    },
    {
      id: "waiting",
      description: "What waits for a person, as a list with one item open beside it",
      routes: ["/waiting"],
      session: "signed-in",
      samples: [],
    },
    {
      id: "routines",
      description: "Every Bot's routines in one list",
      routes: ["/routines"],
      session: "signed-in",
      samples: [],
    },
    {
      id: "settings",
      description: "Settings: appearance, models, the server and sign-in security",
      routes: ["/settings", "/settings/*"],
      session: "signed-in",
      samples: [],
    },
    {
      id: "company",
      description: "The Company section: its start and the operating policy",
      routes: ["/company", "/company/*"],
      session: "signed-in",
      samples: [],
    },
    {
      id: "board",
      description: "The Board: Hermes's Kanban columns with dragging, and one card's page",
      routes: ["/board", "/board/$cardId"],
      session: "signed-in",
      samples: [],
    },
    {
      id: "files",
      description:
        "The working folder: a folder's entries and uploads, one file's reader, and what Bots handed over",
      routes: ["/files", "/files/view", "/files/handed-over", "/files/handed/$fileId"],
      session: "signed-in",
      samples: [],
    },
    {
      id: "welcome",
      description: "The first-run welcome of a new installation",
      routes: ["/welcome", "/welcome/*"],
      session: "signed-in",
      samples: [],
    },
    {
      id: "links",
      description:
        "Pages opened from a link outside the app: a desktop sign-in and a connection's sign-in return",
      routes: ["/device", "/connection-return/$connection"],
      session: "signed-in",
      samples: [],
    },
  ],
};

export const budgets: Readonly<Record<SurfaceId, SurfaceBudget>> = { web };

/** The family's vital ceilings: its own overrides, else the surface's. */
export function vitalCeilings(surface: SurfaceBudget, family: RouteFamily): VitalCeilings {
  return { ...surface.vitals, ...family.vitals };
}

/** The family's per-route JavaScript ceiling: its own, else the surface's. */
export function routeJsCeiling(surface: SurfaceBudget, family: RouteFamily): Ceiling {
  return family.routeJs ?? surface.routeJs;
}
