import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { queryRecords } from "../src/work-engine.mjs";
import {
  brief,
  cli,
  create,
  edit,
  finishTask,
  fixture,
  get,
  installCli,
  readyTask,
  transition,
} from "./helpers/work-fixture.mjs";

test("brief, ownership, evidence and terminal gates protect the full task lifecycle", () => {
  const root = fixture();
  const draft = create(root);
  assert.throws(() => transition(root, draft, "ready"), {
    code: "INCOMPLETE_BRIEF",
  });
  assert.throws(() => transition(root, draft, "done"), {
    code: "INVALID_TRANSITION",
  });
  const ready = transition(root, edit(root, draft, { body: brief() }), "ready");
  const active = transition(root, ready, "in_progress");
  assert.equal(active.owner, "session-a");
  assert.throws(() => edit(root, active, { actor: "session-b", priority: "high" }), {
    code: "OWNER_CONFLICT",
  });
  assert.throws(() => transition(root, active, "done"), {
    code: "INCOMPLETE_ACCEPTANCE",
  });
  assert.throws(() => edit(root, active, { body: brief().replace("one alert", "something") }), {
    code: "SCOPE_LOCKED",
  });
  const checked = edit(root, active, { body: brief("Sample", "task", true) });
  assert.throws(() => transition(root, checked, "done"), {
    code: "MISSING_EVIDENCE",
  });
  const proved = edit(root, checked, {
    body: brief("Sample", "task", true, "2026-09-12: the consumer fixture passed both cases."),
  });
  const done = transition(root, proved, "done");
  assert.equal(done.status, "done");
  assert.equal(done.owner, null);
  assert.equal(done.history.at(-1).from, "in_progress");
  assert.equal(done.path, draft.path);
  assert.equal(done.date, draft.date);
  assert.throws(() => edit(root, done, { priority: "high" }), {
    code: "TERMINAL_RECORD",
  });
  assert.throws(() => transition(root, done, "ready"), {
    code: "REASON_REQUIRED",
  });
  assert.equal(
    transition(root, done, "ready", {
      reason: "Runtime regression requires another verification.",
    }).status,
    "ready",
  );
});

test("block, blocker update, release, cancellation and reclaim record reasons without expiring ownership", () => {
  const root = fixture();
  const active = transition(root, readyTask(root), "in_progress");
  assert.throws(() => transition(root, active, "blocked"), {
    code: "REASON_REQUIRED",
  });
  const blocked = transition(root, active, "blocked", {
    reason: "Waiting for the test provider.",
  });
  assert.equal(blocked.owner, null);
  const revised = edit(root, blocked, {
    reason: "Provider is available; fixture data is still missing.",
  });
  assert.equal(revised.reason, revised.history.at(-1).reason);
  const ready = transition(root, revised, "ready");
  const reclaimed = transition(root, ready, "in_progress", {
    actor: "session-b",
  });
  assert.equal(reclaimed.owner, "session-b");
  const released = transition(root, reclaimed, "ready", {
    actor: "session-b",
    reason: "Handing off with fixture details in Notes.",
  });
  assert.equal(released.owner, null);
  const cancelled = transition(root, released, "cancelled", {
    reason: "The maintainer withdrew this objective.",
  });
  assert.equal(cancelled.reason, "The maintainer withdrew this objective.");
  assert.equal(
    transition(root, cancelled, "ready", { reason: "Objective reinstated." }).status,
    "ready",
  );
});

test("dependencies gate start, cancellation does not satisfy them, and reopening cannot invalidate active work", () => {
  const root = fixture();
  const prerequisite = readyTask(root, { name: "Prerequisite" });
  const dependent = readyTask(root, {
    name: "Consumer",
    dependsOn: [prerequisite.id],
  });
  assert.equal(get(root, dependent).ready, false);
  assert.throws(() => transition(root, dependent, "in_progress"), {
    code: "UNSATISFIED_DEPENDENCY",
  });
  const cancelled = transition(root, prerequisite, "cancelled", {
    reason: "Provider unavailable.",
  });
  assert.throws(() => transition(root, dependent, "in_progress"), {
    code: "UNSATISFIED_DEPENDENCY",
  });
  const reinstated = transition(root, cancelled, "ready", {
    reason: "Provider restored.",
  });
  const done = finishTask(root, reinstated);
  assert.equal(get(root, dependent).ready, true);
  transition(root, dependent, "in_progress");
  assert.throws(() => transition(root, done, "ready", { reason: "Recheck implementation." }), {
    code: "UNSATISFIED_DEPENDENCY",
  });
  assert.equal(get(root, done).status, "done");
});

test("plan membership is single-source and closure requires completed delivery plus its own evidence", () => {
  const root = fixture();
  const draft = create(root, { kind: "plan", name: "Stock alert rollout" });
  const drafted = edit(root, draft, { body: brief(draft.title, "plan") });
  assert.throws(() => transition(root, drafted, "ready"), {
    code: "EMPTY_PLAN",
  });
  const task = readyTask(root, { plan: draft.id });
  const planReady = transition(root, get(root, draft), "ready");
  assert.throws(() => transition(root, task, "in_progress"), {
    code: "INACTIVE_PLAN",
  });
  const active = transition(root, planReady, "in_progress");
  assert.deepEqual(active.tasks, [task.id]);
  assert.deepEqual(active.progress, {
    total: 1,
    done: 0,
    cancelled: 0,
    open: 1,
  });
  assert.throws(() => create(root, { plan: active.id }), {
    code: "SCOPE_LOCKED",
  });
  const proved = edit(root, active, {
    body: brief(
      active.title,
      "plan",
      true,
      "Integration fixture reached the consumer and confirmed the rejection path.",
    ),
  });
  assert.throws(() => transition(root, proved, "done"), {
    code: "OPEN_PLAN_TASKS",
  });
  const finished = finishTask(root, task);
  const done = transition(root, proved, "done");
  assert.deepEqual(done.progress, { total: 1, done: 1, cancelled: 0, open: 0 });
  assert.throws(() => transition(root, finished, "ready", { reason: "Reopen task." }), {
    code: "OPEN_PLAN_TASKS",
  });
});

test("a plan cannot report delivery when all its tasks were cancelled", () => {
  const root = fixture();
  const plan = create(root, { kind: "plan" });
  const task = create(root, { plan: plan.id });
  transition(root, task, "cancelled", { reason: "Scope withdrawn." });
  const ready = transition(
    root,
    edit(root, plan, {
      body: brief("Sample", "plan", true, "No delivery took place."),
    }),
    "ready",
  );
  const active = transition(root, ready, "in_progress");
  assert.throws(() => transition(root, active, "done"), {
    code: "EMPTY_DELIVERY",
  });
  assert.equal(
    transition(root, active, "cancelled", {
      reason: "Whole objective withdrawn.",
    }).status,
    "cancelled",
  );
});

test("hash checks reject stale revisions including direct manual body edits", () => {
  const root = fixture();
  const record = create(root);
  const changed = edit(root, record, { priority: "high" });
  assert.throws(() => edit(root, record, { priority: "low" }), {
    code: "STALE_RECORD",
  });
  const path = join(root, changed.path);
  writeFileSync(path, readFileSync(path, "utf8") + "\nManual checkpoint.\n");
  assert.throws(() => edit(root, changed, { priority: "low" }), {
    code: "STALE_RECORD",
  });
  assert.match(readFileSync(path, "utf8"), /Manual checkpoint/);
});

test("metadata edits preserve Markdown and existing YAML comments", () => {
  const root = fixture();
  const record = create(root);
  const path = join(root, record.path);
  const source = readFileSync(path, "utf8").replace(
    "priority: normal",
    "priority: normal # scheduling decision",
  );
  writeFileSync(path, source);
  const current = get(root, record);
  const changed = edit(root, current, { priority: "high" });
  assert.equal(changed.body, current.body);
  assert.match(readFileSync(path, "utf8"), /# scheduling decision/);
});

test("a body handed in with blank lines at either end is written as the formatter leaves it", () => {
  const root = fixture();
  const record = create(root);
  const changed = edit(root, record, { body: `\n\n${brief()}\n\n\n` });
  const source = readFileSync(join(root, changed.path), "utf8");
  assert.ok(source.endsWith(`${brief().trimEnd()}\n`));
  assert.ok(!source.endsWith("\n\n"), "no blank line at the end");
  assert.match(source, /^---\n[\s\S]*\n---\n\n# /);
});

test("priority ordering and next readiness are computed from current dependency state", () => {
  const root = fixture();
  const first = readyTask(root, { priority: "low" });
  const urgent = readyTask(root, {
    priority: "critical",
    dependsOn: [first.id],
  });
  const normal = readyTask(root);
  assert.deepEqual(
    queryRecords({ root, ready: true }).map((record) => record.id),
    [normal.id, first.id],
  );
  finishTask(root, first);
  assert.deepEqual(
    queryRecords({ root, ready: true }).map((record) => record.id),
    [urgent.id, normal.id],
  );
});

test("real CLI show/edit/transition/list/check are connected to stored state and machine-readable errors", () => {
  const root = fixture();
  installCli(root);
  const record = create(root);
  const file = join(root, "brief.md");
  writeFileSync(file, brief());
  const shown = cli(root, ["show", "--id", record.id, "--json"]);
  assert.equal(shown.status, 0, shown.stderr);
  const hash = JSON.parse(shown.stdout).data.hash;
  const edited = cli(root, [
    "edit",
    "--id",
    record.id,
    "--expect",
    hash,
    "--actor",
    "session-a",
    "--body-file",
    file,
    "--json",
  ]);
  assert.equal(edited.status, 0, edited.stderr);
  const nextHash = JSON.parse(edited.stdout).data.hash;
  const started = cli(root, [
    "transition",
    "--id",
    record.id,
    "--expect",
    nextHash,
    "--actor",
    "session-a",
    "--to",
    "ready",
    "--json",
  ]);
  assert.equal(started.status, 0, started.stderr);
  const next = cli(root, ["next", "--kind", "task", "--json"]);
  assert.equal(JSON.parse(next.stdout).data[0].id, record.id);
  const check = cli(root, ["check", "--json"]);
  assert.deepEqual(JSON.parse(check.stdout), {
    ok: true,
    data: { valid: true, records: 1 },
  });
  const stale = cli(root, [
    "edit",
    "--id",
    record.id,
    "--expect",
    hash,
    "--actor",
    "session-a",
    "--priority",
    "high",
    "--json",
  ]);
  assert.equal(stale.status, 1);
  assert.equal(JSON.parse(stale.stderr).error.code, "STALE_RECORD");
});
