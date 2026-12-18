/**
 * Lab measurement of a page's vitals in Chromium: LCP, CLS and FCP from the
 * `web-vitals` library injected before any page script, and Total Blocking
 * Time from the long tasks between FCP and the end of the load window.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { BrowserContext, Page } from "@playwright/test";

import { watchNetwork } from "../network.ts";
import type { Ceiling, Profile, VitalCeilings } from "./budgets.ts";

export interface VitalsRun {
  readonly lcp: number;
  readonly cls: number;
  readonly tbt: number;
  readonly fcp: number;
  readonly ttfb: number;
  /** Whether the page came from a Vite development server, which serves unbundled modules. */
  readonly development: boolean;
}

/**
 * How a run opens the page: `cold` is a first visit with empty caches and no service worker;
 * `warm` is the installed app opening again, its document and code served by its service worker.
 */
export type Visit = "cold" | "warm";

interface PageVitals {
  lcp?: number;
  cls?: number;
  fcp?: number;
  ttfb?: number;
  longTasks: { start: number; duration: number }[];
}

declare global {
  interface Window {
    __novogentVitals?: PageVitals;
  }
}

/** A task's time past 50 ms blocks input; TBT sums it after first paint. */
const BLOCKING_THRESHOLD_MS = 50;

/** Time after the network quiets for late paints and shifts to land. */
const SETTLE_MS = 1_000;

/**
 * The library's UMD build, which assigns `globalThis.webVitals` when no module
 * system is present. The top-level `var` of its script build does not reach
 * the page's global scope from an init script.
 */
const webVitalsSource = readFileSync(createRequire(import.meta.url).resolve("web-vitals"), "utf8");

/** Runs in the page before its own scripts; the top frame only. */
const collector = () => {
  if (window !== window.top) return;
  const state: PageVitals = { longTasks: [] };
  window.__novogentVitals = state;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries())
      state.longTasks.push({ start: entry.startTime, duration: entry.duration });
  }).observe({ type: "longtask", buffered: true });
  const vitals = (
    globalThis as unknown as {
      webVitals: Record<
        "onLCP" | "onCLS" | "onFCP" | "onTTFB",
        (
          callback: (metric: { value: number }) => void,
          options: { reportAllChanges: boolean },
        ) => void
      >;
    }
  ).webVitals;
  const options = { reportAllChanges: true };
  vitals.onLCP((metric) => (state.lcp = metric.value), options);
  vitals.onCLS((metric) => (state.cls = metric.value), options);
  vitals.onFCP((metric) => (state.fcp = metric.value), options);
  vitals.onTTFB((metric) => (state.ttfb = metric.value), options);
};

/** Installs the collector into every page the context opens. */
export async function installVitals(context: BrowserContext): Promise<void> {
  await context.addInitScript({ content: webVitalsSource });
  await context.addInitScript(collector);
}

/** Applies the profile's viewport, CPU and network throttling to a page; a cold visit clears the cache. */
export async function applyProfile(page: Page, profile: Profile, visit: Visit): Promise<void> {
  await page.setViewportSize(profile.viewport);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  if (visit === "cold") await cdp.send("Network.clearBrowserCache");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpuSlowdown });
  if (profile.network)
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: profile.network.latencyMs,
      downloadThroughput: (profile.network.downloadKbps * 1024) / 8,
      uploadThroughput: (profile.network.uploadKbps * 1024) / 8,
    });
}

/**
 * Sum of each long task's time beyond 50 ms, counting only the part after
 * first contentful paint, as Lighthouse computes TBT.
 */
export function totalBlockingTime(
  longTasks: readonly { start: number; duration: number }[],
  fcp: number,
): number {
  let total = 0;
  for (const task of longTasks) {
    const end = task.start + task.duration;
    if (end <= fcp) continue;
    const counted = end - Math.max(task.start, fcp);
    total += Math.max(0, counted - BLOCKING_THRESHOLD_MS);
  }
  return total;
}

/**
 * The first visit of the installed app: opens `path` unthrottled in a context that allows service
 * workers and waits until the app's worker is active, which happens only after its precache of the
 * document and every script and stylesheet is complete, and controls the page.
 */
export async function installApp(context: BrowserContext, path: string): Promise<void> {
  const page = await context.newPage();
  try {
    await page.goto(path, { waitUntil: "load" });
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (navigator.serviceWorker.controller) return;
      await new Promise<void>((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), {
          once: true,
        }),
      );
    });
  } finally {
    await page.close();
  }
}

/**
 * Opens `path` on a fresh page, cold (cleared cache) or warm (served by the installed app's
 * service worker), waits for the network to quiet and late paints to land, then hides the page so
 * web-vitals reports final values, as it does when a real user leaves. A warm run whose document
 * did not come through the service worker is refused, because it would measure a network load.
 */
export async function measureVitals(
  context: BrowserContext,
  path: string,
  profile: Profile,
  visit: Visit,
): Promise<{ run: VitalsRun; finalUrl: string; status: number | undefined }> {
  const page = await context.newPage();
  try {
    await applyProfile(page, profile, visit);
    // From before the navigation: the entry imports the language catalog before `load` fires.
    const network = watchNetwork(page);
    const response = await page.goto(path, { waitUntil: "load" });
    await network.quiet();
    await page.waitForTimeout(SETTLE_MS);
    if (visit === "warm") {
      const served = await page.evaluate(() => {
        const navigation = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined;
        return navigator.serviceWorker.controller !== null && (navigation?.workerStart ?? 0) > 0;
      });
      if (!served)
        throw new Error(
          `${path}: a warm run was not served by the installed app's service worker; it would measure a network load`,
        );
    }
    const state = await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => "hidden",
      });
      document.dispatchEvent(new Event("visibilitychange"));
      return {
        vitals: window.__novogentVitals,
        // Only a Vite dev server serves modules under /@vite/ and /@id/.
        development: performance
          .getEntriesByType("resource")
          .some((entry) => /^\/@(vite|id)\//.test(new URL(entry.name).pathname)),
      };
    });
    const vitals = state.vitals;
    if (!vitals || vitals.lcp === undefined || vitals.fcp === undefined)
      throw new Error(
        `${path}: the page reported no ${vitals?.fcp === undefined ? "FCP" : "LCP"}; it painted no content inside the load window`,
      );
    return {
      run: {
        lcp: vitals.lcp,
        cls: vitals.cls ?? 0,
        tbt: totalBlockingTime(vitals.longTasks, vitals.fcp),
        fcp: vitals.fcp,
        ttfb: vitals.ttfb ?? 0,
        development: state.development,
      },
      finalUrl: page.url(),
      status: response?.status(),
    };
  } finally {
    await page.close();
  }
}

/** Median of a non-empty list; the middle run is the reported value. */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

type Metric = keyof VitalCeilings;

const metricLabel: Record<Metric, string> = { lcp: "LCP", cls: "CLS", tbt: "TBT" };

const format = (value: number, ceiling: Ceiling) =>
  ceiling.unit === "score" ? value.toFixed(3) : `${Math.round(value)} ms`;

/** One line per metric with a ceiling whose median breaches it. */
export function vitalBreaches(
  label: string,
  runs: readonly VitalsRun[],
  ceilings: Partial<VitalCeilings>,
): string[] {
  const development = runs.some((run) => run.development);
  return (Object.keys(metricLabel) as Metric[]).flatMap((metric) => {
    const ceiling = ceilings[metric];
    if (!ceiling) return [];
    const values = runs.map((run) => run[metric]);
    const value = median(values);
    if (value <= ceiling.max) return [];
    const spread = values.map((each) => format(each, ceiling)).join(", ");
    return [
      `${label}: ${metricLabel[metric]} ${format(value, ceiling)} (median of ${values.length}: ${spread}) > ceiling ${format(ceiling.max, ceiling)} (${ceiling.criterion})${development ? "; measured on a Vite development server, which serves unbundled modules, while the ceiling describes a production build" : ""}`,
    ];
  });
}
