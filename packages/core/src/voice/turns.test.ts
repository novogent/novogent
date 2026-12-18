import assert from "node:assert/strict";
import { test } from "node:test";

import { meterLevel, rmsOf, TurnTaker, type TurnEvent } from "./turns.ts";

const FRAME = 20;
const QUIET = 0.002;
const VOICE = 0.08;
/** A voice under the Bot's own: loud enough for a turn, not enough to cut the Bot off. */
const SOFT = 0.03;
const LOUD = 0.2;

/** Feeds `ms` of frames at one loudness and returns what the detector said. */
function feed(taker: TurnTaker<number>, ms: number, rms: number): TurnEvent<number>[] {
  const events: TurnEvent<number>[] = [];
  for (let at = 0; at < ms; at += FRAME) events.push(...taker.push(at, rms));
  return events;
}

const kinds = (events: TurnEvent<number>[]) => events.map((event) => event.type);

function listening() {
  const taker = new TurnTaker<number>({ frameMs: FRAME });
  taker.setMode("listen");
  feed(taker, 600, QUIET);
  return taker;
}

test("a turn ends after about 800 ms of silence", () => {
  const taker = listening();
  assert.deepEqual(kinds(feed(taker, 1200, VOICE)), ["speech"]);
  assert.deepEqual(kinds(feed(taker, 700, QUIET)), [], "a short pause is part of the turn");
  const end = feed(taker, 200, QUIET);
  assert.deepEqual(kinds(end), ["turn"]);
  const turn = end[0];
  assert.ok(turn?.type === "turn" && turn.ms >= 2000 && turn.frames.length > 0);
});

test("a 100 ms cough is not a turn", () => {
  const taker = listening();
  assert.deepEqual(kinds(feed(taker, 100, VOICE)), ["speech"]);
  assert.deepEqual(kinds(feed(taker, 900, QUIET)), ["nothing"]);
});

test("the start of what was said is kept, so the first word is whole", () => {
  const taker = listening();
  feed(taker, 1000, VOICE);
  const [turn] = feed(taker, 900, QUIET);
  assert.ok(turn?.type === "turn");
  // 300 ms of lead-in before the first loud frame, then the speech and the pause.
  assert.ok(turn.frames.length >= (300 + 1000 + 800) / FRAME - 2);
});

test("the turn under way can be read while it is said, from its lead-in, and not after", () => {
  const taker = listening();
  assert.equal(taker.turn.length, 0);
  feed(taker, 1000, VOICE);
  assert.ok(taker.turn.length >= (300 + 1000) / FRAME - 2);
  feed(taker, 900, QUIET);
  assert.equal(taker.turn.length, 0);
});

test("talking over the Bot needs sustained loud speech, then interrupts it", () => {
  const taker = listening();
  taker.setMode("barge");
  assert.deepEqual(kinds(feed(taker, 200, LOUD)), [], "a short burst is not an interruption");
  assert.deepEqual(kinds(feed(taker, 400, QUIET)), []);
  assert.deepEqual(
    kinds(feed(taker, 1000, SOFT)),
    [],
    "a quiet voice under the Bot's is not enough",
  );
  assert.deepEqual(kinds(feed(taker, 420, LOUD)), ["barge"]);
  assert.equal(taker.mode, "listen", "what was said over the Bot starts the next turn");
  assert.deepEqual(kinds(feed(taker, 900, QUIET)), ["turn"]);
});

test("nothing is heard with the microphone off", () => {
  const taker = listening();
  taker.setMode("off");
  assert.deepEqual(feed(taker, 2000, VOICE), []);
});

test("a tap ends the turn now, and nothing happens without one under way", () => {
  const taker = listening();
  assert.equal(taker.finish(), null);
  feed(taker, 400, VOICE);
  assert.equal(taker.finish()?.type, "turn");
  assert.equal(taker.finish(), null);
});

test("a turn that never pauses is handed over at the longest a turn may run", () => {
  const taker = new TurnTaker<number>({ frameMs: FRAME, maxTurnMs: 2000 });
  taker.setMode("listen");
  feed(taker, 400, QUIET);
  assert.deepEqual(kinds(feed(taker, 2100, VOICE)).slice(0, 2), ["speech", "turn"]);
});

test("loudness is measured as RMS and lifted for a meter", () => {
  assert.equal(rmsOf([]), 0);
  assert.equal(rmsOf([0.5, -0.5, 0.5, -0.5]), 0.5);
  assert.equal(meterLevel(0.125), 0.75);
  assert.equal(meterLevel(2), 1);
});
