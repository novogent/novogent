// `pnpm perf [surface…]` measures vitals on the smoke stack, which serves a
// production build of the web app for these runs. Surface names come first;
// from the first flag on, arguments pass through to Playwright, such as
// `--list` or `--grep chat`.
import { spawnSync } from "node:child_process";

import { surfaceIds } from "./budgets.ts";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const firstFlag = args.findIndex((arg) => arg.startsWith("-"));
const named = firstFlag === -1 ? args : args.slice(0, firstFlag);
const flags = firstFlag === -1 ? [] : args.slice(firstFlag);

const unknown = named.filter((name) => !(surfaceIds as readonly string[]).includes(name));
if (unknown.length > 0) {
  console.error(`Unknown surface ${unknown.join(", ")}; choose from ${surfaceIds.join(", ")}.`);
  process.exit(2);
}
const projects = (named.length > 0 ? named : surfaceIds).map((surface) => `perf-${surface}`);

const result = spawnSync(
  "playwright",
  [
    "test",
    "--config",
    "perf.config.ts",
    ...projects.flatMap((project) => ["--project", project]),
    ...flags,
  ],
  { stdio: "inherit" },
);
if (result.error) throw result.error;
process.exit(result.status ?? 1);
