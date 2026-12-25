import assert from "node:assert/strict";
import { test } from "node:test";

import {
  callClock,
  callReducer,
  initialCallState,
  listenModeFor,
  type CallEvent,
  type CallState,
} from "./call.ts";
import { callStatusKey } from "./words.ts";

const play = (events: CallEvent[], from: CallState = initialCallState) =>
  events.reduce(callReducer, from);

const listening = play([{ type: "start", at: 1, language: "tr" }, { type: "ready" }]);
const answering = play(
  [
    { type: "speech" },
    { type: "heard" },
    { type: "transcribed", text: "What's on today?" },
    { type: "saying", sentence: { id: 1, text: "Two meetings." } },
  ],
  listening,
);

test("a call connects, then listens once the microphone is open", () => {
  assert.equal(play([{ type: "start", at: 1, language: "tr" }]).phase, "connecting");
  assert.equal(listening.phase, "listening");
  assert.equal(listenModeFor(listening), "listen");
});

test("a turn is heard, turned into text, answered out loud, and the line listens again", () => {
  const heard = play([{ type: "speech" }, { type: "heard" }], listening);
  assert.equal(heard.phase, "transcribing");
  assert.equal(listenModeFor(heard), "off", "nothing is heard while the words are read");
  const sent = callReducer(heard, { type: "transcribed", text: " What's on today? " });
  assert.equal(sent.phase, "thinking");
  assert.equal(sent.you, "What's on today?");
  assert.equal(listenModeFor(sent), "barge");
  assert.equal(answering.phase, "speaking");
  assert.equal(answering.spoken?.text, "Two meetings.");
  const done = callReducer(answering, { type: "quiet" });
  assert.equal(done.phase, "listening");
  assert.equal(done.you, null);
  assert.equal(done.spoken, null);
});

test("the words heard so far show while the person talks, and the turn's words replace them", () => {
  const talking = play([{ type: "speech" }, { type: "partial", text: "What's on " }], listening);
  assert.equal(talking.you, "What's on");
  const sent = play(
    [{ type: "heard" }, { type: "transcribed", text: "What's on today?" }],
    talking,
  );
  assert.equal(sent.you, "What's on today?");
  assert.equal(callReducer(answering, { type: "partial", text: "late" }).you, answering.you);
});

test("silence or a cough sends nothing and keeps listening", () => {
  assert.equal(play([{ type: "speech" }, { type: "nothing" }], listening).phase, "listening");
  const empty = play(
    [{ type: "speech" }, { type: "heard" }, { type: "transcribed", text: " " }],
    listening,
  );
  assert.equal(empty.phase, "listening");
  assert.equal(empty.you, null);
});

test("talking over the Bot stops it and the next turn says so", () => {
  const barged = callReducer(answering, { type: "barge" });
  assert.equal(barged.phase, "hearing");
  assert.equal(barged.spoken, null);
  assert.equal(barged.interrupted, true);
  assert.equal(callReducer(barged, { type: "sent" }).interrupted, false);
});

test("the Bot hangs up once its goodbye is said and the line was quiet", () => {
  const bye = play([{ type: "goodbye" }, { type: "quiet" }], answering);
  assert.equal(bye.parting, true, "the line waits a moment for one more thing");
  const ended = callReducer(bye, { type: "hangUp", at: 9 });
  assert.equal(ended.phase, "ended");
  assert.equal(ended.endedAt, 9);
  assert.equal(listenModeFor(ended), "off");
  assert.equal(callReducer(ended, { type: "speech" }), ended, "an ended call takes no more events");
});

test("speaking after the goodbye keeps the call going; a cough after it still hangs up", () => {
  const bye = play([{ type: "goodbye" }, { type: "quiet" }], answering);
  const talking = callReducer(bye, { type: "speech" });
  assert.equal(talking.parting, false, "the line holds while the person talks");
  const cough = callReducer(talking, { type: "nothing" });
  assert.equal(cough.parting, true);
  const more = play(
    [{ type: "speech" }, { type: "heard" }, { type: "transcribed", text: "Oh, one more thing" }],
    bye,
  );
  assert.equal(more.leaving, false);
  assert.equal(more.parting, false);
  assert.equal(more.phase, "thinking");
});

test("talking over the goodbye keeps the call going", () => {
  const bye = callReducer(answering, { type: "goodbye" });
  const barged = callReducer(bye, { type: "barge" });
  assert.equal(barged.leaving, false);
});

test("a live voice that goes quiet before the reply is done shows the Bot working", () => {
  const paused = callReducer(answering, { type: "paused" });
  assert.equal(paused.phase, "thinking");
  assert.equal(paused.spoken, null);
  assert.equal(
    callReducer(listening, { type: "paused" }),
    listening,
    "only a speaking call pauses",
  );
});

test("the Bot needing the person stops the microphone until it works again", () => {
  const waiting = play([{ type: "transcribed", text: "Send it" }, { type: "waiting" }], listening);
  assert.equal(waiting.phase, "waiting");
  assert.equal(listenModeFor(waiting), "off");
  assert.equal(callReducer(waiting, { type: "working" }).phase, "thinking");
});

test("muted or typing instead, the microphone hears nothing", () => {
  assert.equal(listenModeFor(callReducer(listening, { type: "mute", muted: true })), "off");
  assert.equal(listenModeFor(callReducer(listening, { type: "fold", folded: true })), "off");
});

test("a problem shows until the microphone works again", () => {
  const refused = play([
    { type: "start", at: 1, language: "tr" },
    { type: "problem", problem: "micDenied" },
  ]);
  assert.equal(refused.problem, "micDenied");
  assert.equal(refused.phase, "connecting");
  const fixed = callReducer(refused, { type: "ready" });
  assert.equal(fixed.problem, null);
  assert.equal(fixed.phase, "listening");
});

test("a call hears the person's language until it is moved to another", () => {
  assert.equal(listening.language, "tr");
  const moved = callReducer(listening, { type: "language", language: "en" });
  assert.equal(moved.language, "en");
  assert.equal(moved.phase, "listening", "moving the language does not interrupt the call");
  assert.equal(callReducer(moved, { type: "language", language: "en" }), moved);
});

test("asked whether they are there, the person can answer; a silent call ends and says why", () => {
  const waiting = play([{ type: "transcribed", text: "Send it" }, { type: "waiting" }], listening);
  const asked = callReducer(waiting, { type: "unsure" });
  assert.equal(listenModeFor(asked), "listen", "the answer is heard while it needs the screen");
  assert.equal(callReducer(asked, { type: "here" }).asking, false);
  const over = callReducer(asked, { type: "hangUp", at: 9, unheard: true });
  assert.equal(over.asking, false);
  assert.equal(callStatusKey(over), "call.status.unheard");
  assert.equal(callStatusKey(callReducer(asked, { type: "hangUp", at: 9 })), "call.status.ended");
});

test("an answer while the Bot works leaves it on the person's request", () => {
  const answered = play([{ type: "speech" }, { type: "back" }], answering);
  assert.equal(answered.phase, "thinking");
  assert.equal(answered.interrupted, false);
});

test("a call's time reads like a phone's", () => {
  assert.equal(callClock(0), "0:00");
  assert.equal(callClock(7_900), "0:07");
  assert.equal(callClock(12 * 60_000 + 40_000), "12:40");
  assert.equal(callClock(3_729_000), "1:02:09");
  assert.equal(callClock(-5), "0:00");
});
