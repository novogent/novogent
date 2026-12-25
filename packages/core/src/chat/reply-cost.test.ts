import assert from "node:assert/strict";
import { test } from "node:test";

import type { ChatInfo } from "@novogent/api/schemas/chat";

import { costlyReply } from "./reply-cost.ts";

const long: ChatInfo = {
  contextUsed: 160_000,
  contextMax: 200_000,
  cacheWarmUntil: 1_000,
  readPrice: { input: 5, cached: 0.5 },
};

test("a long chat gone cold says what its next reply costs to begin", () => {
  assert.equal(costlyReply(long, 2_000), 0.8);
});

test("nothing is said while it is warm, small, cheap, on a plan or without a price", () => {
  assert.equal(costlyReply(long, 500), null);
  assert.equal(costlyReply({ ...long, contextMax: 1_000_000 }, 2_000), null);
  assert.equal(costlyReply({ ...long, readPrice: { input: 1, cached: 0.1 } }, 2_000), null);
  assert.equal(costlyReply({ ...long, costIncluded: true }, 2_000), null);
  assert.equal(costlyReply({ ...long, readPrice: null }, 2_000), null);
});
