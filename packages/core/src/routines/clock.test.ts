import assert from "node:assert/strict";
import { test } from "node:test";

import { runFace } from "./clock.ts";

const at = (hour: number, minute: number) => new Date(2026, 11, 21, hour, minute).getTime();

test("a run's clock stands at its end and marks the minutes it took", () => {
  assert.deepEqual(runFace(at(17, 16), at(17, 30)), { hour: 165, minute: 180, ran: 14 });
});

test("an hour or more fills the rim, and a run with no known start leaves it bare", () => {
  assert.equal(runFace(at(2, 5), at(3, 10)).ran, 60);
  assert.equal(runFace(null, at(3, 10)).ran, null);
});
