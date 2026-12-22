import assert from "node:assert/strict";
import { test } from "node:test";

import type { Database } from "@novogent/db";

import { signInLimits } from "./rate-limit.ts";

test("an address that invents paths runs out of its own allowance, not of everybody's", async () => {
  const limits = signInLimits({} as Database);
  const rule = { window: 60, max: 3 };
  const tried = await Promise.all(
    Array.from({ length: 200 }, (_, at) =>
      limits.consume(`203.0.113.1|/forget-password/${at}`, rule),
    ),
  );
  assert.equal(tried.filter(({ allowed }) => allowed).length, 100);
  assert.equal((await limits.consume("203.0.113.2|/sign-in/email", rule)).allowed, true);
});
