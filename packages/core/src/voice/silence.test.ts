import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ANSWER_MS,
  HEARING_MS,
  onlyAnswers,
  SILENCE_MS,
  SilenceClock,
  WORK_MS,
} from "./silence.ts";

const SECOND = 1000;
const quiet = { speaking: false, working: false, hearing: false };

/** Looks once a second for `ms`; what the clock asked for, with the second it did. */
function pass(clock: SilenceClock, from: number, ms: number, now = quiet) {
  const steps: [string, number][] = [];
  for (let at = from + SECOND; at <= from + ms; at += SECOND) {
    const step = clock.tick(at, now);
    if (step) steps.push([step, at - from]);
  }
  return steps;
}

test("a silent call asks after two minutes and ends thirty seconds later", () => {
  const clock = new SilenceClock();
  clock.renew(0);
  assert.deepEqual(pass(clock, 0, SILENCE_MS + ANSWER_MS), [
    ["ask", SILENCE_MS],
    ["end", SILENCE_MS + ANSWER_MS],
  ]);
});

test("an answer keeps the call; the question itself does not", () => {
  const clock = new SilenceClock();
  clock.renew(0);
  pass(clock, 0, SILENCE_MS);
  assert.deepEqual(pass(clock, SILENCE_MS, 3 * SECOND, { ...quiet, speaking: true }), []);
  assert.equal(clock.asked, true);
  clock.renew(SILENCE_MS + 3 * SECOND);
  assert.equal(clock.asked, false);
  assert.deepEqual(pass(clock, SILENCE_MS + 3 * SECOND, SILENCE_MS - SECOND), []);
});

test("a short answer is only an answer; words that may ask for something are not", () => {
  assert.equal(onlyAnswers("Yes, I'm still here."), true);
  assert.equal(onlyAnswers("Evet, buradayım"), true);
  assert.equal(onlyAnswers("Yes, and book a table for two as well"), false);
});

test("the clock stands still while the Bot works, for ten minutes", () => {
  const clock = new SilenceClock();
  clock.renew(0);
  const working = { ...quiet, working: true };
  assert.deepEqual(pass(clock, 0, WORK_MS, working), []);
  assert.deepEqual(pass(clock, WORK_MS, SILENCE_MS, working), [["ask", SILENCE_MS]]);
});

test("noise or a sentence not yet understood holds the question back, but not for ever", () => {
  const clock = new SilenceClock();
  clock.renew(0);
  assert.deepEqual(pass(clock, 0, SILENCE_MS + HEARING_MS, { ...quiet, hearing: true }), [
    ["ask", SILENCE_MS + HEARING_MS],
  ]);
});
