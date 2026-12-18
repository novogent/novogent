import { z } from "zod";

import type { HermesHub } from "./hub";

// What a new installation still needs, as the company Hermes answers it: whether the main Bot has
// a model it can think with (`setup.runtime_check`, with `setup.status` behind it) and how many
// conversations each Bot has had (`/api/profiles/sessions`). Read only.

const MAIN = "default";

/** Hermes's "readiness check still in progress; retrying next tick" (tui_gateway/methods_config.py). */
const STILL_CHECKING = 5097;
const CHECK_TRIES = 3;
const CHECK_PAUSE_MS = 1000;

const runtimeCheckSchema = z.object({
  ok: z.boolean(),
  provider: z.string().nullish(),
  model: z.string().nullish(),
  error: z.string().nullish(),
});

const setupStatusSchema = z.object({ provider_configured: z.boolean().nullish() });

/** Whether the main Bot can think: `ready`, `missing`, or `unknown` when Hermes did not say. */
export type ModelReadiness = "ready" | "missing" | "unknown";

const stillChecking = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error && error.code === STILL_CHECKING;

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Asks Hermes the question it asks itself before a chat opens: can the main Bot's model be served?
 * Hermes answers "still checking" while its probe runs, so the check is asked a few times; when it
 * never settles, the looser boot record (`setup.status`) answers whether any provider is set up.
 */
export async function modelReadiness(hub: HermesHub): Promise<ModelReadiness> {
  const main = hub.bot(MAIN);
  for (let attempt = 1; attempt <= CHECK_TRIES; attempt += 1) {
    try {
      const check = await main.call("setup.runtime_check", {}, runtimeCheckSchema);
      return check.ok ? "ready" : "missing";
    } catch (error) {
      if (!stillChecking(error)) break;
      if (attempt < CHECK_TRIES) await pause(CHECK_PAUSE_MS);
    }
  }
  try {
    const status = await main.call("setup.status", {}, setupStatusSchema);
    if (typeof status.provider_configured !== "boolean") return "unknown";
    return status.provider_configured ? "ready" : "missing";
  } catch {
    return "unknown";
  }
}

const sessionTotalsSchema = z.object({
  total: z.number().int().nonnegative(),
  profile_totals: z.record(z.string(), z.number().int().nonnegative()).nullish(),
});

export interface ConversationCounts {
  total: number;
  /** Per Bot id; a Bot Hermes could not read is missing. */
  byBot: Record<string, number>;
}

/**
 * How many conversations people have had with each Bot: every profile's sessions with at least one
 * message, routine runs left out. One read across all profiles that lists no rows.
 */
export async function conversationCounts(hub: HermesHub): Promise<ConversationCounts> {
  const found = await hub.api.request("GET", "/api/profiles/sessions", {
    query: { limit: 0, min_messages: 1, exclude_sources: "cron" },
    schema: sessionTotalsSchema,
  });
  return { total: found.total, byBot: found.profile_totals ?? {} };
}
