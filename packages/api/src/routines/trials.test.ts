import assert from "node:assert/strict";
import { test } from "node:test";

import type { routineTrials } from "@novogent/hermes";

import { toTrial } from "./trials";

const reading = (fields: Partial<routineTrials.TrialReading>): routineTrials.TrialReading => ({
  id: "t1",
  running: false,
  startedAt: 1,
  runs: 1,
  twice: false,
  output: "Three new orders",
  failed: null,
  held: [],
  untried: [],
  ...fields,
});

test("a trial says when its Bot had nothing to report or could not do the work, as a real run does", () => {
  const told = (output: string) => {
    const { status, output: shown, quiet, reason } = toTrial(reading({ output }));
    return { status, shown, quiet, reason };
  };
  assert.deepEqual(told("Three new orders"), {
    status: "done",
    shown: "Three new orders",
    quiet: false,
    reason: null,
  });
  assert.deepEqual(told("[SILENT]"), { status: "done", shown: null, quiet: true, reason: null });
  assert.deepEqual(told("[CRON_FAILURE] No access to the mail"), {
    status: "failed",
    shown: null,
    quiet: false,
    reason: "No access to the mail",
  });
});
