import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";

import type { CallFate } from "../company/hook-actions";
import { CALLS_KEPT, countedCall, forgetCalls, listCalls, recordCall } from "./calls";

const routine = { botId: "b1", routineId: "job1" };
const fate = (outcome: CallFate["outcome"], more: Partial<CallFate> = {}): CallFate => ({
  event: "push",
  outcome,
  reason: null,
  rule: null,
  ...more,
});

test("a routine's calls say why each started nothing, and a flood of refusals is one row", async (t) => {
  const { db, close } = createTestDatabase();
  t.after(close);
  const rule = { test: "has" as const, values: ["invoice"] };
  await recordCall(db, routine, false, fate("skipped", { reason: "rule", rule }));
  for (let n = 0; n < CALLS_KEPT * 2; n++)
    await recordCall(db, routine, false, fate("refused", { event: null, reason: "signature" }));
  await recordCall(db, { ...routine, routineId: "other" }, false, fate("started"));
  const calls = await listCalls(db, routine);
  assert.deepEqual(
    calls.map(({ outcome, reason, rule: missed, times }) => [outcome, reason, missed, times]),
    [
      ["refused", "signature", null, CALLS_KEPT * 2],
      ["skipped", "rule", rule, 1],
    ],
  );
  await forgetCalls(db, routine);
  assert.deepEqual(await listCalls(db, routine), []);
});

test("each call hears how many runs its hour had, those on their way included", async (t) => {
  const { db, close } = createTestDatabase();
  t.after(close);
  const heard: number[] = [];
  const deliver = (outcome: CallFate["outcome"]) =>
    countedCall(
      db,
      routine,
      false,
      async (recent) => {
        heard.push(recent);
        return fate(outcome);
      },
      (answer) => answer,
    );
  await deliver("started");
  await deliver("skipped");
  await Promise.all([deliver("started"), deliver("started")]);
  await recordCall(db, routine, false, fate("started"), Date.now() - 2 * 60 * 60_000);
  await deliver("limited");
  assert.deepEqual(
    heard.sort((a, b) => a - b),
    [0, 1, 1, 2, 3],
  );
});

test("unsigned calls under way take no place of a signed one, and the hour's limit still holds", async (t) => {
  const { db, close } = createTestDatabase();
  t.after(close);
  const LIMIT = 2;
  const call = (signed: boolean) =>
    countedCall(
      db,
      routine,
      false,
      async (recent) => {
        if (recent >= LIMIT) return fate("limited");
        await new Promise((done) => setTimeout(done, 5));
        return signed ? fate("started") : fate("refused", { event: null, reason: "signature" });
      },
      (answer) => answer,
    );
  const answers = await Promise.all([false, false, false, true, true, true].map(call));
  assert.deepEqual(
    answers.map(({ outcome }) => outcome),
    ["refused", "refused", "refused", "started", "started", "limited"],
  );
});
