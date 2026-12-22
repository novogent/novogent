// Has a running development gateway load Novogent's plugin again for every Bot that has it. The
// gateway outlives a smoke run, so without this the next run would test the plugin as it was when
// the gateway started. Run by the smoke stack (tooling/e2e/src/stack/stack.ts), under its lock.
// Usage: tsx scripts/reload-plugins.ts [primary|second]

import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { developmentHome } from "@novogent/scripts/src/dev-hermes.mjs";

import { reloadPlugins } from "../src/control";

const { home } = developmentHome(process.argv[2] === "second" ? "second" : "primary");
const bots = readdirSync(join(home, "profiles")).filter((name) =>
  existsSync(join(home, "profiles", name, "plugins", "novogent")),
);
const failed: string[] = [];
for (const profile of ["default", ...bots]) {
  const outcome = await reloadPlugins({ home }, profile);
  console.log(`${profile}: ${outcome}`);
  if (outcome === "failed") failed.push(profile);
}
if (failed.length > 0) {
  console.error(`The gateway kept the plugins it had for: ${failed.join(", ")}`);
  process.exit(1);
}
