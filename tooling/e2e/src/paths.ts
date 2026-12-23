import { developmentPaths } from "@novogent/scripts/src/dev-hermes.mjs";
import { readdirSync, rmSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The repository root. */
export const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

/** Every output of a smoke or perf run lives under the ignored repository cache. */
export const cacheDir = resolve(repository, ".cache/smoke");

/**
 * Only a checked fixture may receive a smoke run that changes every profile: the development home,
 * the second one, or the workspace `smoke-<n>` that src/smoke.ts gives each part of a run.
 */
export const devHermesVariant = process.env.NOVOGENT_SMOKE_HERMES ?? "primary";
const development = developmentPaths(repository, devHermesVariant);
export const devHermesHome = development.home;
export const devHermesLocks = development.locks;

const RUN_RETENTION_MS = 24 * 60 * 60 * 1000;

export interface RunPaths {
  readonly id: string;
  readonly dir: string;
  readonly results: string;
  readonly report: string;
  readonly logs: string;
}

/**
 * The directory of this run. Playwright clears its output directory when a run
 * starts, so concurrent runs sharing one would delete each other's results. The
 * first load of a config picks the id and exports it, so workers, which load the
 * config again, resolve the same paths; `E2E_RUN_ID` pins it for a caller.
 */
export function runPaths(): RunPaths {
  const inherited = process.env.E2E_RUN_ID;
  const id = inherited ?? `${Date.now()}-${process.pid}`;
  process.env.E2E_RUN_ID = id;
  const dir = resolve(cacheDir, "runs", id);
  if (!inherited) pruneRuns(id);
  return {
    id,
    dir,
    results: resolve(dir, "results"),
    report: resolve(dir, "report.json"),
    logs: resolve(dir, "logs"),
  };
}

export function pruneRuns(current: string): void {
  const runs = resolve(cacheDir, "runs");
  try {
    for (const name of readdirSync(runs)) {
      if (name === current) continue;
      const path = resolve(runs, name);
      if (Date.now() - statSync(path).mtimeMs > RUN_RETENTION_MS)
        rmSync(path, { recursive: true, force: true });
    }
  } catch {
    // No earlier runs, or a concurrent prune removed one first.
  }
}
