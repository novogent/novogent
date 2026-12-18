import assert from "node:assert/strict";
import { test } from "node:test";

import { renderSequence, renderStatus, sequence } from "../src/work-sequence.mjs";

const plan = (id, dependsOn = [], status = "draft") => ({
  id,
  kind: "plan",
  path: `docs/work/plans/2026-09-25-${id}-${id}.md`,
  title: `Plan ${id}`,
  metadata: { status, priority: "normal", owner: null, dependsOn },
});
const task = (
  id,
  { plan: parent = null, dependsOn = [], status = "draft", priority = "normal" } = {},
) => ({
  id,
  kind: "task",
  path: `docs/work/tasks/2026-09-25-${id}-${id}.md`,
  title: `Task ${id}`,
  metadata: { status, priority, owner: null, dependsOn, plan: parent },
});
const steps = (records) =>
  sequence(records).map(({ step, tasks }) => [step, tasks.map((t) => t.id)]);

test("a task comes after its dependencies", () => {
  assert.deepEqual(steps([task("aaaaaaa1"), task("aaaaaaa2", { dependsOn: ["aaaaaaa1"] })]), [
    [1, ["aaaaaaa1"]],
    [2, ["aaaaaaa2"]],
  ]);
});

test("a task waits for every task of the plans its plan depends on", () => {
  const records = [
    plan("pppppp01"),
    plan("pppppp02", ["pppppp01"]),
    task("tttttt01", { plan: "pppppp01" }),
    task("tttttt02", { plan: "pppppp01", dependsOn: ["tttttt01"] }),
    task("tttttt03", { plan: "pppppp02" }),
  ];
  assert.deepEqual(steps(records), [
    [1, ["tttttt01"]],
    [2, ["tttttt02"]],
    [3, ["tttttt03"]],
  ]);
});

test("independent tasks share a step, and the order ignores status", () => {
  const open = [task("aaaaaaa1"), task("aaaaaaa2")];
  const done = [task("aaaaaaa1", { status: "done" }), task("aaaaaaa2", { status: "done" })];
  assert.deepEqual(steps(open), [[1, ["aaaaaaa1", "aaaaaaa2"]]]);
  assert.equal(renderSequence(open), renderSequence(done));
});

test("a dependency cycle is refused", () => {
  assert.throws(
    () =>
      sequence([
        task("aaaaaaa1", { dependsOn: ["aaaaaaa2"] }),
        task("aaaaaaa2", { dependsOn: ["aaaaaaa1"] }),
      ]),
    /dependency cycle/,
  );
});

test("the status view marks runnable work and hides finished tasks", () => {
  const records = [
    plan("pppppp01", [], "in_progress"),
    task("tttttt01", { plan: "pppppp01", status: "done" }),
    task("tttttt02", {
      plan: "pppppp01",
      status: "ready",
      dependsOn: ["tttttt01"],
    }),
    task("tttttt03", {
      plan: "pppppp01",
      status: "ready",
      dependsOn: ["tttttt02"],
    }),
  ];
  const view = renderStatus(records);
  assert.doesNotMatch(view, /tttttt01/);
  assert.match(view, /tttttt02 {2}runnable/);
  assert.match(view, /tttttt03 {2}ready/);
  assert.match(view, /2 open tasks\./);
  assert.match(renderStatus(records, { all: true }), /tttttt01 {2}done/);
});

test("cancelled tasks and the tasks of a cancelled plan leave the order", () => {
  const records = [
    plan("pppppp01", [], "cancelled"),
    task("tttttt01", { plan: "pppppp01", status: "done" }),
    task("aaaaaaa1", { status: "cancelled" }),
    task("aaaaaaa2", { dependsOn: ["aaaaaaa1"] }),
  ];
  assert.deepEqual(steps(records), [[1, ["aaaaaaa2"]]]);
  assert.doesNotMatch(renderSequence(records), /pppppp01|tttttt01|- `aaaaaaa1`/);
});
