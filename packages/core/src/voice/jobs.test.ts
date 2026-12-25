import assert from "node:assert/strict";
import { test } from "node:test";

import type { Helper } from "../chat.ts";
import {
  callJobs,
  inBrief,
  jobName,
  openWork,
  resultText,
  tellsResult,
  workStanding,
} from "./jobs.ts";

const helper = (id: string, status: Helper["status"], rest: Partial<Helper> = {}): Helper => ({
  id,
  goal: `Job ${id}\nDo it well.`,
  batch: id,
  index: 0,
  count: 1,
  status,
  turnAt: 1,
  ...rest,
});

test("a call shows the jobs still out by their names, without the helpers of a helper", () => {
  const helpers = {
    a: helper("a", "running"),
    b: helper("b", "done"),
    c: helper("c", "queued"),
    d: helper("d", "running", { parent: "a" }),
  };
  assert.deepEqual(
    callJobs(helpers).map(({ goal }) => jobName(goal)),
    ["Job a", "Job c"],
  );
  assert.equal(jobName(`${"word ".repeat(30)}end`).length <= 61, true);
});

test("a result is told unless every job in it was stopped", () => {
  const back = (...statuses: Helper["status"][]) => ({
    origin: "helpers" as const,
    helpers: statuses.map((status) => helper(status, status)),
  });
  assert.equal(tellsResult(back("done", "stopped")), true);
  assert.equal(tellsResult(back("stopped")), false);
  assert.equal(tellsResult({}), false, "a person's own turn is followed as its reply");
});

test("a result is the last words of its turn, whatever follows them", () => {
  const text = (words: string) => ({ kind: "text" as const, text: words });
  const step = { kind: "step" as const, id: "s1" };
  assert.equal(resultText({ parts: [text("Checking."), step, text("Done."), text("")] }), "Done.");
  assert.equal(resultText({ parts: [step] }), "");
});

test("a long result is told in its first sentences", () => {
  const sentence = "word ".repeat(40).trim();
  assert.deepEqual(inBrief([sentence, sentence, sentence]), {
    said: [sentence, sentence],
    more: true,
  });
  assert.deepEqual(inBrief(["All done."]), { said: ["All done."], more: false });
});

test("the voice knows what waits for a person first, and no more than it can hold", () => {
  const work = openWork(
    [
      { title: "Send the offer", status: "running" },
      { title: "Old news", status: "done" },
      { title: "Check the bill", status: "blocked" },
    ],
    [{ title: "Renew the plan?" }, { title: null }],
  );
  assert.equal(
    work,
    '"Renew the plan?": waits for a decision. "Check the bill": waits for a person. "Send the offer": in progress.',
  );
  const many = Array.from({ length: 80 }, (_, i) => ({
    title: `Task ${i} ${"x".repeat(200)}`,
    status: "running" as const,
  }));
  const four = ["a", "b", "c", "d", "e"].map((id) =>
    helper(id, "running", { goal: "y ".repeat(80) }),
  );
  const note = workStanding(four, openWork(many, []), "working");
  assert.ok(note.length <= 1400, `${note.length} characters`);
  assert.match(note, /and 1 more/);
  assert.match(note, /And \d+ more\.$/);
});

test("a finished request is not called finished while its jobs run", () => {
  assert.match(workStanding([], "", "said"), /The task is finished/);
  const running = workStanding([helper("a", "running")], "", "said");
  assert.doesNotMatch(running, /finished/);
  assert.match(running, /1\. Job a/);
});
