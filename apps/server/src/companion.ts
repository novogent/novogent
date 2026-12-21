import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

import { NOVOGENT_VERSION } from "@novogent/api/version";
import { HermesHub } from "@novogent/hermes";
import {
  companionLayout,
  companionRequest,
  pairedCompanion,
  saveCompanion,
} from "@novogent/installer/companion-config";

import { connectCompanion } from "./companion-link";

async function serveCompanion() {
  const [, , base, address, mode] = process.argv;
  if (!base || !address) return 1;
  const { layout, workspace } = companionLayout(base, address);
  const existing = pairedCompanion(layout);
  const input =
    mode === "--pair" ? companionRequest.parse(JSON.parse(readFileSync(0, "utf8"))) : null;
  const request = input ?? existing;
  if (!request || request.address !== address || (existing && request.company !== existing.company))
    return 1;
  const hub = await HermesHub.fromEnv(
    {
      HERMES_BIN: request.bin,
      HERMES_AGENT_DIR: request.agentDir,
      HERMES_HOME: layout.hermesHome,
      HERMES_GATEWAY_LOCK_DIR: layout.hermesLocks,
    },
    { cwd: workspace, client: { name: "novogent", version: NOVOGENT_VERSION } },
  );
  const stop = new AbortController();
  const shutdown = () => stop.abort();
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
  try {
    const { identity } = await hub.discover();
    if (existing && existing.identity !== identity) return 1;
    if (input) {
      const { grant, ...config } = input;
      const link = await connectCompanion(config, hub, identity, stop.signal, grant);
      try {
        saveCompanion(layout, { ...config, identity });
      } finally {
        link.close();
        await link.closed;
      }
      return 0;
    }
    if (!existing) return 1;
    let delay = 1000;
    while (!stop.signal.aborted) {
      try {
        const link = await connectCompanion(existing, hub, identity, stop.signal);
        delay = 1000;
        await link.closed;
      } catch {
        if (stop.signal.aborted) break;
      }
      await wait(delay, undefined, { signal: stop.signal }).catch(() => undefined);
      delay = Math.min(delay * 2, 60_000);
    }
    return 0;
  } finally {
    await hub.close();
  }
}

// A launch failure can contain the incoming grant or the stored credential.
process.exitCode = await serveCompanion().catch(() => 1);
