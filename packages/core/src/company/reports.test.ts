import assert from "node:assert/strict";
import { test } from "node:test";

import type { Measurement } from "@novogent/api/schemas/goals";

import { scorecardShare } from "./reports.ts";

const at = (value: number): Measurement => ({
  value,
  unit: "USD",
  sourceFile: "finance/revenue.md",
  note: null,
  by: { kind: "bot", id: "ada" },
  at: 0,
});

test("a scorecard line's share of its target, past it too, and none without a value or a target", () => {
  const share = (thisWeek: Measurement | null, target: number) =>
    scorecardShare({ thisWeek, target, kind: null });
  assert.equal(share(at(2_500), 10_000), 0.25);
  assert.equal(share(at(120), 100), 1.2);
  assert.equal(share(at(-50), 100), -0.5);
  assert.equal(share(null, 100), null);
  assert.equal(share(at(5), 0), null);
});

test("a goal that wants a number to stay low has no share, for 4 of at most 3 is no 133%", () => {
  assert.equal(scorecardShare({ thisWeek: at(4), target: 3, kind: "atMost" }), null);
  assert.equal(scorecardShare({ thisWeek: at(4), target: 8, kind: "atLeast" }), 0.5);
});
