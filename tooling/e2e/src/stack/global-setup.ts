import { resolve } from "node:path";
import type { FullConfig } from "@playwright/test";

import { newCredentials, shareOwner } from "../account.ts";
import { runPaths } from "../paths.ts";
import { startStack } from "./stack.ts";

/**
 * Starts the isolated stack once per run and returns its teardown. Specs read
 * its addresses and the run's owner credentials from the environment, which
 * Playwright passes to its workers; the config's `metadata.webMode` picks how
 * the web app is served.
 */
export default async function globalSetup(config: FullConfig): Promise<() => Promise<void>> {
  const webMode = config.metadata.webMode === "preview" ? "preview" : "dev";
  const run = runPaths();
  const stack = await startStack({
    webMode,
    logDir: run.logs,
    buildDir: resolve(run.dir, "web-build"),
  });
  process.env.E2E_WORKSPACE = stack.workspace;
  process.env.E2E_WEB_URL = stack.web;
  process.env.E2E_SERVER_URL = stack.server;
  process.env.E2E_OWNER_CODE = stack.ownerCode;
  shareOwner(newCredentials());
  console.error(
    `smoke stack: web ${stack.web} (${webMode}), server ${stack.server}, fake model ${stack.fakeModel}; logs ${run.logs}`,
  );
  return () => stack.stop();
}
