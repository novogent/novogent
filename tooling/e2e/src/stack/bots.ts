import { execFile } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

import { isSmokeWorkspace } from "@novogent/scripts/src/dev-hermes.mjs";

import { devHermesHome, devHermesLocks, devHermesVariant } from "../paths.ts";

const run = promisify(execFile);
const env = { ...process.env, HERMES_HOME: devHermesHome, HERMES_GATEWAY_LOCK_DIR: devHermesLocks };

/** The development Bots, by their profile's folder; the main one is the home itself. */
const BOTS = { default: ".", ada: "profiles/ada", bora: "profiles/bora" };

/** What `keepApart` in packages/hermes sets, the mark last, so an interrupted run starts over. */
const SETTINGS = [
  "memory.memory_enabled",
  "memory.user_profile_enabled",
  "auxiliary.background_review.enabled",
  "plugins.entries.novogent.settings.kept_apart",
];

/**
 * Gives the development Bots their own memory back. A spec with a second person has Novogent turn
 * it off for good, and the Bots are shared by every run and by `pnpm hermes:contract`.
 */
export async function restoreMemory(): Promise<void> {
  for (const [profile, folder] of Object.entries(BOTS)) {
    let config: string;
    try {
      config = readFileSync(join(devHermesHome, folder, "config.yaml"), "utf8");
    } catch {
      continue;
    }
    if (!/^\s+kept_apart:/m.test(config)) continue;
    for (const key of SETTINGS)
      await run("hermes", ["-p", profile, "config", "unset", key], { env, timeout: 60_000 });
    // What each person's notes hold there came from a spec. The development home may hold others.
    if (isSmokeWorkspace(devHermesVariant))
      rmSync(join(devHermesHome, folder, "memories", "people"), { recursive: true, force: true });
  }
}
