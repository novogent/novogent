import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

import { startPeerWake } from "@novogent/api/company/wake-actions";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { HermesHub, isWorking } from "@novogent/hermes";
import { trustSystemCertificates } from "@novogent/installer/certificates";
import {
  checkReplacement,
  companionLayout,
  companionRequest,
  markCompanionConnected,
  pairedCompanion,
  saveCompanion,
} from "@novogent/installer/companion-config";

import { verifyCompanion } from "./plugin-routes";
import { connectCompanion } from "./companion-link";

async function serveCompanion() {
  const [, , base, address, mode] = process.argv;
  if (!base || !address || (mode !== undefined && !["--verify", "--idle", "--pair"].includes(mode)))
    return 1;
  const { layout, workspace } = companionLayout(
    base,
    address,
    mode === "--idle" ? "install" : "start",
  );
  const existing = pairedCompanion(layout);
  const input =
    mode === "--pair" ? companionRequest.parse(JSON.parse(readFileSync(0, "utf8"))) : null;
  const request = input ?? existing;
  if (!request || request.address !== address || (existing && request.company !== existing.company))
    return 1;
  if (input) checkReplacement(layout, input, input.replacement);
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
    const { identity, profiles } = await hub.discover();
    if (existing && existing.identity !== identity) return 1;
    if (input) {
      const { grant, replacement, ...config } = input;
      if (replacement) {
        const bindings = new Map(replacement.bindings.map((row) => [row.profile, row.proof]));
        if (
          bindings.size !== replacement.bindings.length ||
          bindings.size !== profiles.length ||
          profiles.some((row) => bindings.get(row.profile.name) !== row.proof)
        )
          return 1;
      }
      const link = await connectCompanion(config, hub, identity, stop.signal, grant, replacement);
      try {
        saveCompanion(layout, { ...config, identity }, replacement);
      } finally {
        link.close();
        await link.closed;
      }
      return 0;
    }
    if (!existing) return 1;
    if (mode === "--idle") return (await isWorking(hub)) ? 1 : 0;
    if (mode === "--verify") {
      await verifyCompanion(hub, identity, stop.signal);
      return 0;
    }
    let delay = 1000;
    while (!stop.signal.aborted) {
      try {
        const link = await connectCompanion(existing, hub, identity, stop.signal);
        try {
          if ((await link.admitted) && !link.signal.aborted) {
            await startPeerWake(hub, link.signal);
            link.signal.throwIfAborted();
            markCompanionConnected(layout, identity);
            delay = 1000;
          }
          await link.closed;
        } finally {
          link.close();
        }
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

trustSystemCertificates();
// A launch failure can contain the incoming grant or the stored credential.
process.exitCode = await serveCompanion().catch(() => 1);
