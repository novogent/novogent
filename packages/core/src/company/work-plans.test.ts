import assert from "node:assert/strict";
import { test } from "node:test";

import type { PlanPart } from "@novogent/api/schemas/work-plans";

import { canResumePlan, canStopPlan, planDone, planGroups } from "./work-plans.ts";

const part = (number: number, state: PlanPart["state"], after: number[] = []) => ({
  number,
  state,
  after,
});

test("parts stand in the order they can start, side by side where nothing holds them", () => {
  const parts = [part(1, "done"), part(2, "failed"), part(3, "later", [1, 2])];
  assert.deepEqual(
    planGroups(parts).map((group) => group.map(({ number }) => number)),
    [[1, 2], [3]],
  );
  assert.equal(planDone(parts), 1);
  assert.equal(canStopPlan(parts), true);
  assert.equal(canResumePlan(parts), true);
});

test("a finished plan offers neither Stop nor Resume, and a part whose earlier one is gone starts", () => {
  const parts = [part(2, "done", [1]), part(3, "blocked", [2])];
  assert.deepEqual(planGroups(parts), [[parts[0]], [parts[1]]]);
  assert.equal(canStopPlan(parts), false);
  assert.equal(canResumePlan(parts), false);
});
