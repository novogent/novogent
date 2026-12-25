import assert from "node:assert/strict";
import { test } from "node:test";

import { goalStanding, type GoalAim } from "./goal-state.ts";

const NOW = Date.parse("2026-12-03T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const aim: GoalAim = {
  kind: "atLeast",
  target: 20,
  targetTo: null,
  unit: "investors",
  dueDay: null,
  rhythm: "week",
  hand: null,
};
const read = (value: number, at = NOW) => ({ value, unit: aim.unit, at });
const state = (changes: Partial<GoalAim>, value: number, now = NOW) =>
  goalStanding({ ...aim, ...changes }, read(value, now), now, "UTC")?.state;

test("each kind of goal is judged by the way that is better for it", () => {
  assert.deepEqual(
    [20, 16, 9].map((value) => state({}, value)),
    ["onTrack", "atRisk", "behind"],
  );
  const low = { kind: "atMost", target: 3 } as const;
  assert.deepEqual(
    [2.4, 3.5, 4].map((value) => state(low, value)),
    ["onTrack", "atRisk", "behind"],
  );
  const range = { kind: "between", target: 10, targetTo: 20 } as const;
  assert.deepEqual(
    [15, 24, 5].map((value) => state(range, value)),
    ["onTrack", "atRisk", "behind"],
  );
  const due = { kind: "yesNo", dueDay: "2026-12-31" } as const;
  assert.deepEqual([state(due, 1), state(due, 0)], ["onTrack", "atRisk"]);
});

test("a near miss is behind once the last day has passed", () => {
  assert.equal(state({ dueDay: "2026-12-03" }, 16), "atRisk");
  assert.equal(state({ dueDay: "2026-12-02" }, 16), "behind");
});

test("no kind is no judgement, and a number in another unit is none", () => {
  assert.equal(goalStanding({ ...aim, kind: null }, read(30), NOW, "UTC"), null);
  const other = goalStanding(aim, { value: 30, unit: "USD", at: NOW }, NOW, "UTC");
  assert.deepEqual([other?.state, other?.value], [null, null]);
});

test("a number is old past its rhythm, and a state by hand stands over it", () => {
  const late = goalStanding(aim, read(30, NOW - 9 * DAY), NOW, "UTC");
  assert.deepEqual([late?.state, late?.old], ["onTrack", true]);
  assert.equal(
    goalStanding({ ...aim, rhythm: "month" }, read(30, NOW - 9 * DAY), NOW, "UTC")?.old,
    false,
  );
  const hand = goalStanding({ ...aim, hand: { state: "behind" } }, read(30), NOW, "UTC");
  assert.deepEqual([hand?.state, hand?.byHand], ["behind", true]);
});
