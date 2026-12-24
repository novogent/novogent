import { execFile } from "node:child_process";
import { promisify } from "node:util";

import { z } from "zod";

import type { HermesHub } from "./hub";
import { hermesProcessEnv, type HermesInstall } from "./install";
import { limitAllSenders } from "./messaging";

const run = promisify(execFile);

// How the company Hermes is doing (`/api/status`) and its setup summary (`hermes dump`). Its update
// is `./update`.

const pressureSchema = z.enum(["ok", "elevated", "critical", "unknown"]);
export type HermesPressure = z.infer<typeof pressureSchema>;

const componentSchema = z.object({ status: z.string() });

const statusSchema = z.object({
  version: z.string(),
  overall: z.string().nullish(),
  gateway_running: z.boolean(),
  gateway_state: z.string().nullish(),
  components: z
    .object({
      gateway: componentSchema.nullish(),
      storage: componentSchema.nullish(),
      platforms: z
        .object({
          status: z.string(),
          configured: z.number().nullish(),
          connected: z.number().nullish(),
        })
        .nullish(),
    })
    .nullish(),
  memory: z
    .object({
      pressure: pressureSchema,
      system_total_mb: z.number().nullish(),
      system_available_mb: z.number().nullish(),
    })
    .nullish(),
  disk: z
    .object({
      pressure: pressureSchema,
      total_mb: z.number().nullish(),
      free_mb: z.number().nullish(),
    })
    .nullish(),
  /** Present only on a loopback bind, which is how this server runs its Hermes. */
  hermes_home: z.string().nullish(),
});
export type HermesStatus = z.infer<typeof statusSchema>;

export function readStatus(hub: HermesHub): Promise<HermesStatus> {
  return hub.api.request("GET", "/api/status", { schema: statusSchema });
}

const codeSchema = z.object({
  client_code_sha: z.string().nullish(),
  endpoint: z.object({ code_sha: z.string().nullish() }).nullish(),
});

/**
 * Whether the gateway runs older code than the installed Hermes, as after an update that could not
 * restart it; null when Hermes does not say, as while an update holds the gateway.
 */
export async function gatewayIsOld(install: HermesInstall): Promise<boolean | null> {
  try {
    const { stdout } = await run(
      install.bin,
      ["-p", "default", "gateway", "ensure", "--json", "--no-replace", "--timeout", "60"],
      { env: hermesProcessEnv(install), timeout: 90_000 },
    );
    const { client_code_sha: installed, endpoint } = codeSchema.parse(JSON.parse(stdout));
    return installed && endpoint?.code_sha ? installed !== endpoint.code_sha : null;
  } catch {
    return null;
  }
}

/**
 * Restarts the gateway when nothing runs on it. False when Hermes refused: without a terminal it
 * does while a turn, a routine or delegated work is live. `messaging.restartGateway` interrupts.
 */
export async function renewGateway(hub: HermesHub): Promise<boolean> {
  await limitAllSenders(hub, "default").catch(() => undefined);
  try {
    await run(hub.install.bin, ["-p", "default", "gateway", "restart", "--detach"], {
      env: hermesProcessEnv(hub.install),
      timeout: 180_000,
    });
  } catch {
    return false;
  }
  hub.restarting();
  return true;
}

const DUMP_WAIT_MS = 30_000;
const DUMP_POLL_MS = 500;
const actionSchema = z.object({
  running: z.boolean().nullish(),
  exit_code: z.number().nullish(),
  lines: z.array(z.string()).nullish(),
});

/**
 * Hermes's setup summary for support (`hermes dump`, run by `POST /api/ops/dump`): versions, the
 * model, which keys are set (never their values), counts and changed settings, with credentials in
 * them redacted. It holds no messages, memory or files.
 */
export async function readDump(hub: HermesHub): Promise<string> {
  const { name } = await hub.api.request("POST", "/api/ops/dump", {
    schema: z.object({ name: z.string().min(1) }),
  });
  const until = Date.now() + DUMP_WAIT_MS;
  for (;;) {
    const state = await hub.api.request("GET", `/api/actions/${encodeURIComponent(name)}/status`, {
      query: { lines: 2000 },
      schema: actionSchema,
    });
    if (!state.running) {
      if (state.exit_code != null && state.exit_code !== 0)
        throw new Error(`hermes dump exited with ${state.exit_code}`);
      return (state.lines ?? []).join("\n").trim();
    }
    if (Date.now() > until) throw new Error("hermes dump did not finish in time");
    await new Promise((resolve) => setTimeout(resolve, DUMP_POLL_MS));
  }
}
