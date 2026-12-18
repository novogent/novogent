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
  assert.equal(scorecardShare({ thisWeek: at(2_500), target: 10_000 }), 0.25);
  assert.equal(scorecardShare({ thisWeek: at(120), target: 100 }), 1.2);
  assert.equal(scorecardShare({ thisWeek: at(-50), target: 100 }), -0.5);
  assert.equal(scorecardShare({ thisWeek: null, target: 100 }), null);
  assert.equal(scorecardShare({ thisWeek: at(5), target: 0 }), null);
});
