import { defineConfig, devices, type PlaywrightTestConfig } from "@playwright/test";

import { chooseChromium } from "./browser.ts";
import { runPaths } from "./paths.ts";

/**
 * The settings every harness config shares. One worker and no retries: the
 * specs share one stack and one development Hermes, and a capture that passes
 * only on a retry is not evidence. Traces and failure screenshots stay off
 * because both record what a spec types, the run's passwords included.
 */
export function harnessConfig(overrides: PlaywrightTestConfig): PlaywrightTestConfig {
  const run = runPaths();
  const chromium = chooseChromium();
  if (chromium.source === "missing")
    console.error("No Chromium found for the specs; run `pnpm smoke:browsers`.");
  // Keeps the page's accessibility snapshot, which holds typed field values, out of a failure's error context.
  process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";
  return defineConfig({
    outputDir: run.results,
    fullyParallel: false,
    workers: 1,
    retries: 0,
    forbidOnly: true,
    timeout: 300_000,
    expect: { timeout: 10_000 },
    reporter: [["list"], ["json", { outputFile: run.report }]],
    ...overrides,
    use: {
      ...devices["Desktop Chrome"],
      trace: "off",
      screenshot: "off",
      video: "off",
      serviceWorkers: "block",
      launchOptions: chromium.executablePath ? { executablePath: chromium.executablePath } : {},
      ...overrides.use,
    },
  });
}
