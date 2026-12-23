import assert from "node:assert/strict";
import { test } from "node:test";

import { modelWarnings } from "./model-warnings";

// The texts Hermes 1.0.8 writes: `hermes_cli/model_cost_guard.py` and `model_data_policy_guard.py`,
// joined by a blank line in `model_selection_guards.py`.
const cost = `!!! EXPENSIVE MODEL WARNING !!!

example/large has known pricing above Hermes' safety threshold.
Input tokens: $30.00/M
Output tokens: $180.00/M
Threshold: more than $20/M input tokens or more than $100/M output tokens.
Confirm only if you intend to use this model.`;
const training = `!!! CONTRIBUTOR TIER — TRAINS ON YOUR DATA !!!

This is Meta's contributor tier. Selecting it permits Meta to use your
prompts and completions to train future Meta models.

Confirm only if training on your prompts and completions is acceptable.`;

test("each reason in Hermes's confirmation text is told apart, both when both apply", () => {
  assert.deepEqual(modelWarnings(cost), [{ kind: "cost" }]);
  assert.deepEqual(modelWarnings(training), [{ kind: "training" }]);
  assert.deepEqual(modelWarnings(`${cost}\n\n${training}`), [
    { kind: "cost" },
    { kind: "training" },
  ]);
});

test("a reason Novogent does not know keeps Hermes's own words and is never called a price", () => {
  assert.deepEqual(modelWarnings(`!!! REGION NOTICE !!!\n\nRuns in one region.\n\n${cost}`), [
    { kind: "other", message: "REGION NOTICE\n\nRuns in one region." },
    { kind: "cost" },
  ]);
  assert.deepEqual(modelWarnings("Are you sure?"), [{ kind: "other", message: "Are you sure?" }]);
  assert.deepEqual(modelWarnings(""), [{ kind: "other", message: "" }]);
});
