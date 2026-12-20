import assert from "node:assert/strict";
import { test } from "node:test";

import { checkout } from "../src/order.mjs";

test("points take money off and earn on what is paid", () => {
  const result = checkout([{ priceCents: 8500, quantity: 2 }], 250);
  assert.deepEqual(result, { totalCents: 15000, pointsSpent: 200, pointsEarned: 15 });
});

test("a discount never goes below zero", () => {
  assert.equal(checkout([{ priceCents: 500, quantity: 1 }], 500).totalCents, 0);
});
