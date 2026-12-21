/**
 * The live half of `pnpm perf`: one test per sample of every family of a
 * surface, measured on the smoke stack serving a production build of the web
 * app, and compared with the family's ceilings. Each sample is opened warm, as
 * the installed app opens from its service worker cache, against the vital
 * ceilings, and cold, as a first visit, against the family's first-visit LCP
 * ceiling. Each test writes a stamped JSON sidecar before it fails.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { type BrowserContext, devices } from "@playwright/test";

import { developmentBots } from "../account.ts";
import { cacheDir } from "../paths.ts";
import { evidenceStamp } from "../stamp.ts";
import { test } from "../test.ts";
import { budgets, type SurfaceId, vitalCeilings } from "./budgets.ts";
import {
  installApp,
  installVitals,
  measureVitals,
  median,
  vitalBreaches,
  type Visit,
  type VitalsRun,
} from "./vitals.ts";

/** Runs per sample and visit; the median is compared, so one noisy run cannot pass or fail a page. */
const RUNS = 3;

const medians = (runs: readonly VitalsRun[]) => ({
  lcp: median(runs.map((run) => run.lcp)),
  cls: median(runs.map((run) => run.cls)),
  tbt: median(runs.map((run) => run.tbt)),
  fcp: median(runs.map((run) => run.fcp)),
  ttfb: median(runs.map((run) => run.ttfb)),
});

/** Compare the sample's pathname without a trailing slash. */
const normalize = (pathname: string) => pathname.replace(/(.)\/+$/, "$1");

/** Registers the live vitals tests of one surface. */
export function defineVitalsTests(surfaceId: SurfaceId): void {
  const surface = budgets[surfaceId];
  for (const family of surface.families) {
    test.describe(family.id, () => {
      test.use({ session: family.session });
      for (const route of family.samples) {
        test(route, async ({ browser, context, session, owner, stack }, info) => {
          test.setTimeout(2 * RUNS * 90_000 + 120_000);
          const sample = route.includes("$botId")
            ? route.replace("$botId", (await developmentBots(stack, owner)).ada)
            : route;
          const coldLcp = family.coldLcp;
          if (!coldLcp)
            throw new Error(
              `${family.id} has samples but no first-visit LCP ceiling (coldLcp in budgets.ts)`,
            );
          const measure = async (into: BrowserContext, visit: Visit): Promise<VitalsRun[]> => {
            const runs: VitalsRun[] = [];
            for (let run = 0; run < RUNS; run++) {
              const result = await measureVitals(into, sample, surface.profile, visit);
              if (result.status === undefined || result.status >= 400)
                throw new Error(
                  `${sample} answered ${result.status ?? "nothing"}; a failed page is not a measurement`,
                );
              const landed = normalize(new URL(result.finalUrl).pathname);
              if (landed !== normalize(sample))
                throw new Error(
                  `${sample} redirected to ${landed}; the run would measure another page (check the family's session and sample in budgets.ts)`,
                );
              runs.push(result.run);
            }
            return runs;
          };
          // The harness blocks service workers, so the shared context gives first visits.
          await installVitals(context);
          const cold = await measure(context, "cold");
          const installed = await browser.newContext({
            ...devices["Desktop Chrome"],
            baseURL: stack.web,
            serviceWorkers: "allow",
            storageState: session === "signed-in" ? await owner.session() : undefined,
          });
          let warm: VitalsRun[];
          try {
            await installVitals(installed);
            await installApp(installed, sample);
            warm = await measure(installed, "warm");
          } finally {
            await installed.close();
          }
          const ceilings = vitalCeilings(surface, family);
          const label = `${surfaceId} ${family.id} ${sample}`;
          const breaches = [
            ...vitalBreaches(`${label} warm`, warm, ceilings),
            ...vitalBreaches(`${label} first visit`, cold, { lcp: coldLcp }),
          ];
          const directory = resolve(cacheDir, "perf", surfaceId);
          mkdirSync(directory, { recursive: true });
          const slug = `${family.id}-${sample}`
            .replace(/[^A-Za-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
          const file = resolve(directory, `${slug}.json`);
          const sidecar = {
            surface: surfaceId,
            family: family.id,
            path: sample,
            profile: surface.profile,
            ...evidenceStamp(),
            at: new Date().toISOString(),
            development: [...warm, ...cold].some((run) => run.development),
            runs: { warm, cold },
            median: { warm: medians(warm), cold: medians(cold) },
            ceilings: { warm: ceilings, cold: { lcp: coldLcp } },
            breaches,
          };
          writeFileSync(file, `${JSON.stringify(sidecar, null, 2)}\n`);
          await info.attach(`${family.id} vitals`, { path: file, contentType: "application/json" });
          if (breaches.length > 0) throw new Error(breaches.join("\n"));
        });
      }
    });
  }
}
