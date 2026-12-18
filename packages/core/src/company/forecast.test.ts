import assert from "node:assert/strict";
import { test } from "node:test";

import { limitReachedOn } from "./forecast.ts";

test("at the rate of the month so far, half the limit spent in ten days is reached ten days on", () => {
  const reached = limitReachedOn({
    spentCents: 5_000,
    limitCents: 10_000,
    month: "2026-12",
    now: new Date(2026, 11, 11).getTime(),
  });
  assert.deepEqual(reached, new Date(2026, 11, 21));
});

test("a rate that reaches the limit only after the month ends gives no day", () => {
  const reached = limitReachedOn({
    spentCents: 1_000,
    limitCents: 10_000,
    month: "2026-12",
    now: new Date(2026, 11, 11).getTime(),
  });
  assert.equal(reached, null);
});
