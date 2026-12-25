import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesHub } from "@novogent/hermes";

import { controlBudget } from "./budget-actions";

/** A Hermes with one routine that a stop turned off, whose time passed an hour ago. */
function hubWith(schedule: { kind: string; expr?: string; run_at?: string }) {
  const hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  const job = {
    id: "r1",
    profile: "ada",
    schedule,
    enabled: false,
    next_run_at: new Date(Date.now() - 3_600_000).toISOString(),
  };
  const asked: string[] = [];
  hub.api.request = async (method, path, input) => {
    if (method !== "GET") asked.push(path);
    if (path.endsWith("/resume")) {
      // As Hermes answers a job that can never start again.
      if (schedule.kind === "once") throw new Error("Cannot resume");
      job.enabled = true;
    }
    return input.schema.parse(path === "/api/cron/jobs" ? [job] : job);
  };
  return { hub, job, asked };
}

const enable = { op: "enable", routine: "r1", enabled: true } as const;

test("a stop that ends leaves a one-off whose time passed off, and turns a repeating one on", async () => {
  const once = hubWith({ kind: "once", run_at: "2026-12-01T09:00:00Z" });
  await controlBudget(once.hub, "ada", enable);
  assert.deepEqual([once.job.enabled, once.asked], [false, []]);

  const daily = hubWith({ kind: "cron", expr: "0 9 * * *" });
  await controlBudget(daily.hub, "ada", enable);
  assert.equal(daily.job.enabled, true);
});
