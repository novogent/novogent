import { existsSync } from "node:fs";
import { chromium } from "@playwright/test";

/** System Chromium builds the harness falls back to, in order. */
export const systemChromiums = [
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/usr/bin/google-chrome-stable",
] as const;

export interface ChromiumChoice {
  /** The executable to launch; undefined when none exists and `pnpm smoke:browsers` must run. */
  readonly executablePath?: string;
  readonly source: "E2E_CHROMIUM" | "pinned" | "system" | "missing";
}

/**
 * The Chromium the specs launch: `E2E_CHROMIUM` when set, else the build the
 * installed Playwright pins (present after `pnpm smoke:browsers` downloads it),
 * else a system Chromium, so a machine with one needs no download. A browser
 * of another Playwright revision in the cache is not used: its protocol may
 * not match the pinned client.
 */
export function chooseChromium(env: NodeJS.ProcessEnv = process.env): ChromiumChoice {
  if (env.E2E_CHROMIUM) return { executablePath: env.E2E_CHROMIUM, source: "E2E_CHROMIUM" };
  const pinned = chromium.executablePath();
  if (existsSync(pinned)) return { executablePath: pinned, source: "pinned" };
  const system = systemChromiums.find((path) => existsSync(path));
  return system ? { executablePath: system, source: "system" } : { source: "missing" };
}
