import { z } from "zod";

import type { HermesHub } from "./hub";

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
  /** A turn is in flight on the gateway, for any Bot it serves (Hermes's own drain gate). */
  gateway_busy: z.boolean().nullish(),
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
