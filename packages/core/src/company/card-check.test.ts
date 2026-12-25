import assert from "node:assert/strict";
import { test } from "node:test";

import { checkInput, checkStory, doneLines, doneProblem } from "./card-check.ts";

test("the typed points become one line each, and a card without one is checked by nobody", () => {
  assert.deepEqual(doneLines("- Every total is there\n\n2. The file opens \n3 pages"), [
    "Every total is there",
    "The file opens",
    "3 pages",
  ]);
  assert.deepEqual(checkInput({ text: "It opens", checker: "bora" }), {
    doneWhen: ["It opens"],
    checkedBy: "bora",
  });
  assert.deepEqual(checkInput({ text: " \n", checker: "bora" }), { doneWhen: [], checkedBy: null });
});

test("more points than a card holds, or a very long one, are named before they are sent", () => {
  assert.equal(doneProblem("a\nb\nc\nd\ne"), null);
  assert.equal(doneProblem("a\nb\nc\nd\ne\nf"), "tooMany");
  assert.equal(doneProblem("a".repeat(301)), "tooLong");
});

test("a card done without a check that accepted it says so", () => {
  const verdict = { id: "v", botId: "bora", round: 1, lines: [], left: "Send it", at: 1 };
  const check = (passed: boolean, accepted = passed) => ({
    botId: "bora",
    able: true,
    accepted,
    verdicts: [{ ...verdict, passed }],
  });
  assert.equal(checkStory({ status: "done", check: check(true) }).unchecked, false);
  assert.equal(checkStory({ status: "done", check: check(true) }).left, "Send it");
  assert.equal(checkStory({ status: "done", check: check(false) }).unchecked, true);
  const returned = checkStory({ status: "done", check: check(true, false) });
  assert.equal(returned.unchecked, true, "sent back by hand since, and not checked again");
  assert.equal(checkStory({ status: "review", check: null }).unchecked, false);
});
