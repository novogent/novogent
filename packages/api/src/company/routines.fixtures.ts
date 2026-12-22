import assert from "node:assert/strict";

import { routineHooks, type HermesHub } from "@novogent/hermes";

/**
 * Has `hub` answer as a Hermes whose profile holds the routine, with a webhook that is on, off or
 * absent. Anything else asked of it fails the test.
 */
export function holdRoutine(
  hub: HermesHub,
  { profile, id }: { profile: string; id: string },
  hook: "on" | "off" | null = null,
): void {
  const subscription = {
    name: routineHooks.hookName(profile, id),
    description: `Starts routine ${id} of ${profile} (Novogent)`,
    signature: "github",
    secret_set: true,
    enabled: hook === "on",
  };
  const answers: Record<string, unknown> = {
    "/api/cron/jobs": [{ id, profile }],
    "/api/config": {},
    "/api/webhooks": { subscriptions: hook ? [subscription] : [] },
  };
  hub.api.request = async (method, path, { schema }) => {
    assert.equal(method, "GET");
    return schema.parse(answers[path] ?? assert.fail(`Unexpected ${path}`));
  };
}
