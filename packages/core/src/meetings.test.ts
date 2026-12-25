import assert from "node:assert/strict";
import { test } from "node:test";

import { meetingMoves, meetingStage, notingMinutes, tasksToAdd } from "./meetings.ts";

test("an ended call shows what became of the notes, and whether there was a call at all", () => {
  const ended = { state: "ended", notes: "none", noticeAt: null } as const;
  assert.equal(meetingStage(ended), "ended");
  assert.equal(meetingStage({ ...ended, noticeAt: 1 }), "empty");
  assert.equal(meetingStage({ ...ended, noticeAt: 1, notes: "writing" }), "writing");
  assert.equal(meetingStage({ ...ended, state: "waiting" }), "waiting");
});

test("a call is looked at until its notes had the time to begin", () => {
  const ended = { state: "ended", notes: "none", noticeAt: 1, endedAt: 100_000 } as const;
  assert.equal(meetingMoves(ended, 101_000), true);
  assert.equal(meetingMoves(ended, 200_000), false);
  assert.equal(meetingMoves({ ...ended, notes: "writing" }, 200_000), true);
  assert.equal(notingMinutes({ noticeAt: 100_000 }, 221_000), 2);
});

test("one press leaves out a task somebody outside took on and one that is a card already", () => {
  assert.deepEqual(
    tasksToAdd([
      { here: true, cardId: null },
      { here: false, cardId: null },
      { here: null, cardId: null },
      { here: true, cardId: "t-1" },
    ]),
    [0, 2],
  );
});
