import { z } from "zod";

import type { HermesApi } from "./api";
import { assertProfileName } from "./profile-name";

// Whether a toolset can run where the Bot lives, which Hermes's own list does not say: it calls one
// configured when its service needs nothing more, also where the program or the screen is missing.
// Novogent's plugin runs the checks Hermes builds a Bot's tool list from.

const PLUGIN = "/api/plugins/novogent/tools";
type Api = Pick<HermesApi, "request">;

export interface ToolChecks {
  /** By toolset; one that is not named cannot be judged from outside a conversation. */
  runs: Readonly<Record<string, boolean>>;
  /** Why the toolset asked about does not run, in English; null when it does or nobody can say. */
  why: string | null;
}

const checksSchema = z.object({
  runs: z.record(z.string(), z.boolean()),
  why: z.string().nullable(),
});

/** Every toolset's check, and the reason of `explain`. A check that cannot be made judges nothing. */
export async function checkTools(api: Api, profile: string, explain?: string): Promise<ToolChecks> {
  assertProfileName(profile);
  return api
    .request("POST", `${PLUGIN}/check`, {
      body: { profile, ...(explain ? { explain } : {}) },
      schema: checksSchema,
    })
    .catch(() => ({ runs: {}, why: null }));
}

/**
 * Makes the routines' tools agree with a switch Hermes wrote for the chats. It never undoes that
 * switch: a routine that lacks a tool says so in its run, and off holds there without this.
 */
export async function switchInRoutines(
  api: Api,
  profile: string,
  name: string,
  enabled: boolean,
): Promise<void> {
  assertProfileName(profile);
  await api
    .request("POST", `${PLUGIN}/routines`, {
      body: { profile, name, enabled },
      schema: z.unknown(),
    })
    .catch(() => undefined);
}

const actionSchema = z.object({
  running: z.boolean().nullish(),
  exit_code: z.number().nullish(),
});

/** How the newest install of a tool's program stands; Hermes keeps one record for all of them. */
export async function toolInstall(
  api: Api,
  profile: string,
): Promise<"running" | "failed" | "none"> {
  const action = await api
    .request("GET", "/api/actions/tools-post-setup/status", { profile, schema: actionSchema })
    .catch(() => null);
  if (action?.running) return "running";
  return action?.exit_code ? "failed" : "none";
}
