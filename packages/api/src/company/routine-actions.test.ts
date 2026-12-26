import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesApiError } from "@novogent/hermes";

import { enrollmentFixture } from "./enrollment.fixtures";
import {
  executeRoutine,
  routineAction,
  routineResult,
  type RoutineAction,
} from "./routine-actions";

const job = { id: "shared", profile: "default" };
const missing = { op: "error", code: "NOT_FOUND", reason: "" };
const refused = { op: "error", code: "ROUTINE_REFUSED", reason: "" };
const create = {
  op: "create",
  name: "Report",
  when: { kind: "every", minutes: 60 },
  from: { kind: "own", instruction: "Write a report" },
  channels: [],
  result: "review",
} satisfies RoutineAction;

test("routine actions accept only Novogent fields and a workspace check", () => {
  const update = { op: "update", routineId: job.id };
  assert.ok(routineAction.safeParse({ ...update, check: { file: "checks/report.py" } }).success);
  for (const invalid of [
    { ...create, check: { file: "checks/report.py" } },
    { op: "list", profile: "other" },
    { op: "runs", routineId: job.id, limit: 51 },
    { op: "remove", routineId: ".." },
    { ...create, botId: "other" },
    { ...create, script: "outside.sh" },
    { ...create, when: { ...create.when, command: "run" } },
    { ...create, from: { ...create.from, profile: "other" } },
    { ...update, workdir: "outside" },
    { ...update, check: { file: "../outside" } },
    { ...update, check: { file: "report.py", command: "run" } },
    { ...update, deliver: "bot-chat:other" },
  ])
    assert.equal(routineAction.safeParse(invalid).success, false);
  assert.equal(
    routineResult.safeParse({
      op: "get",
      value: { job: { ...job, workdir: "outside" }, check: null },
    }).success,
    false,
  );
});

test("lists and histories read only the bound profile and leave local job paths on its host", async (t) => {
  const { second } = await enrollmentFixture(t);
  const reads: string[] = [];
  second.api.request = async (method, path, input) => {
    assert.equal(method, "GET");
    if (path === "/api/cron/jobs") {
      assert.equal(input.query?.profile, job.profile);
      return input.schema.parse([
        { ...job, profile: "other", scheduler_heartbeat_age_s: 400 },
        { ...job, script: "local.sh", workdir: "host-folder" },
      ]);
    }
    if (path === "/api/profiles") return input.schema.parse({ profiles: [] });
    if (path === "/api/status")
      return input.schema.parse({ version: "1.0.7", gateway_running: true });
    assert.equal(path, "/api/cron/jobs/shared/runs");
    assert.equal(input.profile, job.profile);
    assert.equal(input.query?.limit, 20);
    reads.push(path);
    return input.schema.parse({ runs: [{ id: "run", preview: "Report" }] });
  };
  const entry = { job, check: { file: "local.sh", args: [], managed: false, changed: false } };
  assert.deepEqual(await executeRoutine(second, job.profile, { op: "list" }), {
    op: "list",
    value: { jobs: [entry], scheduler: { running: true } },
  });
  const result = await executeRoutine(second, job.profile, { op: "recentRuns" });
  assert.ok(result.op === "recentRuns");
  assert.equal(result.value.length, 1);
  assert.deepEqual(result.value[0]?.check, entry.check);
  assert.equal(result.value[0]?.runs[0]?.output, "Report");
  assert.deepEqual(reads, ["/api/cron/jobs/shared/runs"]);
});

test("a run's result is the last thing the Bot wrote, not what it said between its steps", async (t) => {
  const { second } = await enrollmentFixture(t);
  second.api.request = async (_method, path, input) => {
    if (path === "/api/cron/jobs") return input.schema.parse([job]);
    if (path.endsWith("/runs"))
      return input.schema.parse({
        runs: [{ id: "run-of-many-steps", source: "cron", started_at: 1, ended_at: 2 }],
      });
    return input.schema.parse({
      messages: [
        { role: "user", content: "Report" },
        { role: "assistant", content: "I look first." },
        { role: "tool", content: "Found" },
        { role: "assistant", content: "All is well." },
      ],
    });
  };
  const result = await executeRoutine(second, job.profile, {
    op: "runs",
    routineId: job.id,
    limit: 1,
  });
  assert.ok(result.op === "runs");
  assert.equal(result.value[0]?.output, "All is well.");
});

test("a trial is one run of a copy no list shows, and a routine that knows its last report runs twice", async (t) => {
  const { second } = await enrollmentFixture(t);
  const jobs: Record<string, unknown>[] = [
    {
      ...job,
      name: "[bot:default] Mail",
      prompt: "Write to them.",
      script: "local.sh",
      deliver: "telegram",
      skills: ["mail"],
      context_from: ["self"],
    },
  ];
  const runs: Record<string, unknown>[] = [];
  second.api.request = async (method, path, input) => {
    const body = input.body as Record<string, unknown> | undefined;
    if (path === "/api/profiles") return input.schema.parse({ profiles: [] });
    if (path === "/api/status")
      return input.schema.parse({ version: "1.0.7", gateway_running: true });
    if (path === "/api/cron/jobs" && method === "POST") {
      const made = {
        ...body,
        schedule: { kind: "interval", minutes: 60 },
        id: "copy",
        profile: job.profile,
        created_at: new Date().toISOString(),
      };
      jobs.push(made);
      return input.schema.parse(made);
    }
    if (path === "/api/cron/jobs") return input.schema.parse(jobs);
    if (method === "PUT") Object.assign(jobs[1] ?? {}, body?.updates);
    if (method === "DELETE") jobs.pop();
    if (path.endsWith("/trigger"))
      runs.unshift({ id: `trial-${runs.length}`, source: "cron", started_at: 1, ended_at: 2 });
    if (path.endsWith("/runs")) return input.schema.parse({ runs });
    if (path.endsWith("/messages"))
      return input.schema.parse({ messages: [{ role: "assistant", content: "Nothing new." }] });
    return input.schema.parse(jobs[1] ?? {});
  };
  const act = (op: "prepareTrial" | "runTrial" | "trial" | "endTrial") =>
    executeRoutine(second, job.profile, { op, routineId: job.id });

  assert.deepEqual(await act("prepareTrial"), { op: "prepareTrial", value: { id: "copy" } });
  const copy = jobs[1];
  assert.deepEqual(
    [copy?.name, copy?.deliver, copy?.script, copy?.skills, copy?.context_from],
    ["[novogent:trial:shared] Mail", "local", undefined, ["mail"], [job.id]],
  );
  const listed = await executeRoutine(second, job.profile, { op: "list" });
  assert.ok(listed.op === "list");
  assert.deepEqual(
    listed.value.jobs.map((each) => each.job.id),
    [job.id],
  );

  await act("runTrial");
  const first = await act("trial");
  assert.ok(first.op === "trial");
  assert.equal(first.value?.running, true, "the second run began");
  assert.deepEqual(copy?.context_from, ["self"]);
  const both = await act("trial");
  assert.ok(both.op === "trial");
  assert.deepEqual(
    [both.value?.running, both.value?.runs, both.value?.failed, both.value?.output],
    [false, 2, null, "Nothing new."],
  );
  assert.deepEqual(await act("endTrial"), { op: "endTrial", value: { id: "copy" } });
  assert.equal(jobs.length, 1);
  assert.deepEqual(await act("trial"), { op: "trial", value: null });
});

test("a result kept as a card keeps word of a failed run out of the chat too", async (t) => {
  const { second } = await enrollmentFixture(t);
  const sent: unknown[] = [];
  const held = { ...job, deliver: "bot-chat:default", failure_deliver: "bot-chat:default" };
  second.api.request = async (method, path, input) => {
    if (method !== "GET") sent.push(input.body);
    if (path === "/api/profiles") return input.schema.parse({ profiles: [] });
    return input.schema.parse(method === "GET" ? [held] : held);
  };
  const update = (result: "card" | "review") =>
    executeRoutine(second, job.profile, { op: "update", routineId: job.id, result });
  await update("card");
  assert.match(JSON.stringify(sent.at(-1)), /"failure_deliver":"local"/);
  await update("review");
  assert.doesNotMatch(JSON.stringify(sent.at(-1)), /failure_deliver/);
});

test("a new reminder comes late rather than never, and a person's choice to skip stays", async (t) => {
  const { second } = await enrollmentFixture(t);
  const sent: unknown[] = [];
  let held: Record<string, unknown> = job;
  second.api.request = async (method, path, input) => {
    if (method !== "GET") sent.push(input.body);
    if (path === "/api/profiles") return input.schema.parse({ profiles: [] });
    return input.schema.parse(method === "GET" ? [held] : held);
  };
  const last = () => JSON.stringify(sent.at(-1));
  const when = { kind: "once", at: Date.UTC(2026, 11, 1, 9) } as const;
  await executeRoutine(second, job.profile, { ...create, when });
  assert.match(last(), /"catch_up":true/);
  await executeRoutine(second, job.profile, { ...create, when, ifMissed: "skip" });
  assert.match(last(), /"catch_up":false/);

  const update = { op: "update", routineId: job.id, when } as const;
  await executeRoutine(second, job.profile, update);
  assert.match(last(), /"catch_up":true/);
  held = { ...job, catch_up: false };
  await executeRoutine(second, job.profile, update);
  assert.doesNotMatch(last(), /catch_up/);
});

test("a routine that repeats reads its last report, and a deleted source leaves the list", async (t) => {
  const { second } = await enrollmentFixture(t);
  const sent: unknown[] = [];
  const held = { ...job, context_from: ["self", "gone", "nightly"] };
  second.api.request = async (method, path, input) => {
    if (method !== "GET") sent.push(input.body);
    if (path === "/api/profiles") return input.schema.parse({ profiles: [] });
    return input.schema.parse(method === "GET" ? [held, { ...job, id: "nightly" }] : held);
  };
  const run = async (action: RoutineAction) => {
    sent.length = 0;
    await executeRoutine(second, job.profile, action);
    const body = JSON.stringify(sent);
    return /"context_from":(\[[^\]]*\])/.exec(body)?.[1];
  };
  assert.equal(await run(create), '["self"]');
  const once = { kind: "once", at: Date.UTC(2026, 11, 1, 9) } as const;
  assert.equal(await run({ ...create, when: once }), "[]");
  assert.equal(await run({ ...create, watch: "https://shop.test/prices" }), "[]");

  const update = { op: "update", routineId: job.id } as const;
  assert.equal(await run({ ...update, remembers: false }), '["nightly"]');
  assert.equal(await run({ ...update, startsFrom: null }), '["self"]');
  assert.equal(await run({ ...update, name: "Renamed" }), undefined);
});

test("stopping a run cancels it in Hermes and says whether one was in flight", async (t) => {
  const { second } = await enrollmentFixture(t);
  let live = true;
  second.api.request = async (method, path, input) => {
    if (method === "GET") return input.schema.parse([job]);
    assert.equal(`${method} ${path}`, "POST /api/cron/jobs/shared/cancel");
    assert.equal(input.profile, job.profile);
    return input.schema.parse({ cancelled: live });
  };
  const stop = () => executeRoutine(second, job.profile, { op: "stop", routineId: job.id });
  assert.deepEqual(await stop(), { op: "stop", value: { stopped: true } });
  live = false;
  assert.deepEqual(await stop(), { op: "stop", value: { stopped: false } });
});

test("a missing profile job cannot fall through to Hermes's cross-profile search", async (t) => {
  const { second } = await enrollmentFixture(t);
  const calls: string[] = [];
  second.api.request = async (method, path, input) => {
    calls.push(method + " " + path);
    return input.schema.parse([{ ...job, profile: "other" }]);
  };
  const actions: RoutineAction[] = [
    { op: "get", routineId: job.id },
    { op: "runs", routineId: job.id, limit: 2 },
    { op: "setOn", routineId: job.id, on: false },
    { op: "update", routineId: job.id, check: { file: "report.py", args: [] } },
    { op: "runNow", routineId: job.id },
    { op: "stop", routineId: job.id },
    { op: "remove", routineId: job.id },
  ];
  for (const action of actions)
    assert.deepEqual(await executeRoutine(second, job.profile, action), missing);
  assert.deepEqual(
    calls,
    actions.map(() => "GET /api/cron/jobs"),
  );
});

test("a blueprint created for a foreign profile never updates or removes the local namesake", async (t) => {
  const { second } = await enrollmentFixture(t);
  const calls: string[] = [];
  second.api.request = async (method, path, input) => {
    assert.equal(input.profile, job.profile);
    calls.push(method + " " + path);
    if (path === "/api/cron/blueprints")
      return input.schema.parse({
        blueprints: [
          { key: "brief", title: "Brief", description: "", fields: [], schedule: "0 * * * *" },
        ],
      });
    return input.schema.parse({ ...job, profile: "other" });
  };
  assert.deepEqual(
    await executeRoutine(second, job.profile, {
      ...create,
      from: { kind: "preset", key: "brief", values: {} },
    }),
    missing,
  );
  assert.deepEqual(calls, ["GET /api/cron/blueprints", "POST /api/cron/blueprints/instantiate"]);
});

test("writes check channels on the owning host and retain review delivery on channel edits", async (t) => {
  const { second } = await enrollmentFixture(t);
  const writes: unknown[] = [];
  second.api.request = async (method, path, input) => {
    assert.equal(input.profile ?? input.query?.profile, job.profile);
    if (path === "/api/cron/delivery-targets")
      return input.schema.parse({
        targets: [
          { id: "telegram", name: "Telegram" },
          { id: "slack", name: "Slack", home_target_set: false },
        ],
      });
    if (method === "GET") return input.schema.parse([{ ...job, deliver: "bot-chat:default" }]);
    writes.push(input.body);
    return input.schema.parse(job);
  };
  for (const action of [
    { ...create, channels: ["slack"] },
    { op: "update", routineId: job.id, channels: ["slack"] },
  ] satisfies RoutineAction[])
    assert.deepEqual(await executeRoutine(second, job.profile, action), refused);
  assert.equal(writes.length, 0);
  assert.deepEqual(await executeRoutine(second, job.profile, create), {
    op: "create",
    value: { job, check: null },
  });
  assert.deepEqual(
    await executeRoutine(second, job.profile, {
      op: "update",
      routineId: job.id,
      channels: ["telegram"],
      check: null,
    }),
    { op: "update", value: { job, check: null } },
  );
  assert.deepEqual(writes, [
    {
      name: "[bot:default] Report",
      schedule: "every 1h",
      deliver: "bot-chat:default",
      catch_up: true,
      context_from: ["self"],
      prompt: "Write a report",
    },
    { updates: { deliver: "bot-chat:default,telegram", script: "" } },
  ]);
});

test("mismatched writes and refused checks return bounded errors without host diagnostics", async (t) => {
  const { second } = await enrollmentFixture(t);
  second.api.request = async (method, _path, input) =>
    input.schema.parse(method === "GET" ? [job] : { ...job, id: "unrelated" });
  assert.deepEqual(
    await executeRoutine(second, job.profile, { op: "setOn", routineId: job.id, on: true }),
    missing,
  );
  assert.deepEqual(
    await executeRoutine(second, job.profile, {
      op: "update",
      routineId: job.id,
      check: { file: "report.py", args: [] },
    }),
    {
      ...refused,
      reason: "The company has no working folder.",
    },
  );
  second.api.request = async () => {
    throw new HermesApiError("Diagnostics", 422, {
      detail: "Invalid schedule\nBackend diagnostics",
    });
  };
  assert.deepEqual(await executeRoutine(second, job.profile, create), {
    ...refused,
    reason: "Invalid schedule",
  });
  second.api.request = async () => {
    throw new HermesApiError("Diagnostics", 400, { detail: "Missing /local/file" });
  };
  assert.deepEqual(await executeRoutine(second, job.profile, create), refused);
});
