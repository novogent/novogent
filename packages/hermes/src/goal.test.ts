import assert from "node:assert/strict";
import { test } from "node:test";

import { toControl } from "./events";
import { draftedGoal } from "./goal";

test("a goal in one sentence has its terms drafted, and a control or a written goal does not", () => {
  assert.equal(draftedGoal(" Put the page online "), "draft Put the page online");
  for (const own of [
    "pause",
    "stop",
    "resume last goal",
    "gate list",
    "add a photo",
    "-- pause it",
  ])
    assert.equal(draftedGoal(own), own);
  const written = "Put the page online\nverify: it answers";
  assert.equal(draftedGoal(written), written);
});

test("the control snapshot carries the terms, the criteria added later and the last check", () => {
  const goal = {
    title: "Put the page online",
    status: "active",
    turns_used: 1,
    max_turns: 20,
  };
  const read = (more: object) =>
    toControl({ goal: { ...goal, ...more }, loop: null } as Parameters<typeof toControl>[0]).goal;
  const full = read({
    contract: { outcome: "The page is online.", verification: "It answers 200", stop_when: "" },
    subgoals: ["○ It has a photo"],
    last_verdict: "continue",
    last_reason: "There is no photo yet.",
  });
  assert.deepEqual(full?.terms, {
    done: "The page is online; It answers 200; It has a photo",
    doNot: "",
    within: "",
    stopIf: "",
  });
  assert.deepEqual(full?.check, { met: false, reason: "There is no photo yet." });
  assert.equal(read({})?.check, undefined);
});
