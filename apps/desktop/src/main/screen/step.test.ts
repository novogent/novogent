import assert from "node:assert/strict";
import { test } from "node:test";

import type { ScreenAnswer } from "../../shared/channels.ts";
import { ScreenStep, type StepHost } from "./step.ts";

const TAKEN: ScreenAnswer = { ok: true, png: new Uint8Array([1]) };

function step(over: Partial<StepHost<string>> = {}) {
  const seen = { away: 0, back: 0 };
  const steps = new ScreenStep<string>({
    allowed: async () => true,
    stepAside: () => {
      seen.away += 1;
      return { done: Promise.resolve(), back: () => void (seen.back += 1) };
    },
    hold: async () => ["screen"],
    ask: async () => TAKEN,
    within: 1_000,
    warn: () => undefined,
    ...over,
  });
  return { steps, seen };
}

/** An `ask` that waits until it is cancelled, as with a person who has not chosen yet. */
const waits = (_shots: string[], signal: AbortSignal) =>
  new Promise<ScreenAnswer>((resolve) => {
    signal.addEventListener("abort", () => resolve({ ok: false, problem: "cancelled" }));
  });

test("the finished picture comes back with the windows", async () => {
  const { steps, seen } = step();
  assert.deepEqual(await steps.take(), TAKEN);
  assert.deepEqual(seen, { away: 1, back: 1 });
  assert.equal(steps.running, false);
});

test("the windows come back whatever fails", async () => {
  const fails = async () => {
    throw new Error("no");
  };
  const failing: Partial<StepHost<string>>[] = [
    { hold: fails },
    { ask: fails },
    { hold: () => new Promise(() => undefined), within: 5 },
  ];
  for (const over of failing) {
    const { steps, seen } = step(over);
    assert.deepEqual(await steps.take(), { ok: false, problem: "failed" });
    assert.deepEqual([seen.back, steps.running], [1, false]);
  }
});

test("a refused permission leaves the windows where they are", async () => {
  const { steps, seen } = step({ allowed: async () => false });
  assert.deepEqual(await steps.take(), { ok: false, problem: "cancelled" });
  assert.deepEqual(seen, { away: 0, back: 0 });
});

test("a cancel ends the step, and a second press meanwhile starts none", async () => {
  const { steps, seen } = step({ ask: waits });
  const first = steps.take();
  assert.deepEqual(await steps.take(), { ok: false, problem: "cancelled" });
  await new Promise((resolve) => setImmediate(resolve));
  steps.cancel();
  assert.deepEqual(await first, { ok: false, problem: "cancelled" });
  assert.deepEqual(seen, { away: 1, back: 1 });
});
