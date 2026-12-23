import { execFile } from "node:child_process";
import { promisify } from "node:util";

import type { HermesHub } from "./hub";
import { hermesProcessEnv } from "./install";

const run = promisify(execFile);

/** Hermes first waits up to two minutes for the default plugins a new profile is still installing. */
const SWITCH_TIMEOUT_MS = 180_000;
/** As often as Hermes's own installer tries. */
const ATTEMPTS = 3;

/** Another writer changed the profile's settings between Hermes's reading and its write. */
const raced = (error: unknown): boolean =>
  error instanceof Error &&
  "stderr" in error &&
  typeof error.stderr === "string" &&
  error.stderr.includes("SelectionRaced");

/**
 * Turns a plugin on or off in a profile, never letting it replace Hermes's own tools. Hermes writes
 * nothing when the profile's settings changed meanwhile, and each new try reads them again.
 */
export async function switchPlugin(
  hub: Pick<HermesHub, "install">,
  profile: string,
  plugin: string,
  on: boolean,
): Promise<void> {
  const change = on ? ["enable", plugin, "--no-allow-tool-override"] : ["disable", plugin];
  for (let attempt = 1; ; attempt++) {
    try {
      await run(hub.install.bin, ["-p", profile, "plugins", ...change], {
        env: hermesProcessEnv(hub.install),
        timeout: SWITCH_TIMEOUT_MS,
        maxBuffer: 1 << 20,
      });
      return;
    } catch (error) {
      if (attempt === ATTEMPTS || !raced(error)) throw error;
    }
  }
}
