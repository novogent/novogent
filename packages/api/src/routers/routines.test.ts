import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { routines as hermesRoutines } from "@novogent/hermes";
import { call } from "@orpc/server";

import { enrollmentFixture } from "../company/enrollment.fixtures";
import { whenSchema, type When } from "../schemas/routines";
import {
  blueprintValues,
  deliverTo,
  pinFields,
  routinesRouter,
  toHermesSchedule,
  toPreset,
  toRoutine,
  toRun,
  toSchedule,
} from "./routines";

// The mapping between Hermes's cron jobs and Novogent's routines. Fixtures are shaped like the
// answers of the development Hermes (0.23.4) to `/api/cron/jobs`, `/runs` and `/blueprints`.

const botId = `b~${"a".repeat(32)}`;
const job = (fields: Partial<hermesRoutines.CronJob> = {}): hermesRoutines.CronJob =>
  hermesRoutines.cronJobSchema.parse({
    id: "332c455dad2a",
    name: "[bot:ada] Morning briefing",
    prompt: "Give me a short morning briefing.",
    schedule: { kind: "cron", expr: "0 9 * * 1,3,5", display: "0 9 * * 1,3,5" },
    enabled: true,
    state: "scheduled",
    created_at: "2026-11-28T23:44:51.018929+02:00",
    next_run_at: "2026-11-30T09:00:00+03:00",
    last_run_at: null,
    last_status: null,
    failure_streak: 0,
    deliver: "bot-chat:ada",
    timezone: "Europe/Istanbul",
    profile: "ada",
    scheduler_heartbeat_age_s: 31.4,
    ...fields,
  });

test("a time on chosen days reads back as the time and days, and writes the same cron line", () => {
  const schedule = toSchedule(job());
  assert.deepEqual(schedule, { kind: "time", hour: 9, minute: 0, days: [1, 3, 5] });
  assert.equal(
    toHermesSchedule({ kind: "time", hour: 9, minute: 0, days: [5, 1, 3, 3] }),
    "0 9 * * 1,3,5",
  );
  assert.equal(
    toHermesSchedule({ kind: "time", hour: 7, minute: 30, days: [1, 2, 3, 4, 5] }),
    "30 7 * * 1-5",
  );
  assert.equal(
    toHermesSchedule({ kind: "time", hour: 7, minute: 5, days: [0, 1, 2, 3, 4, 5, 6] }),
    "5 7 * * *",
  );
  assert.deepEqual(toSchedule(job({ schedule: { kind: "cron", expr: "30 8 * * 1-5" } })), {
    kind: "time",
    hour: 8,
    minute: 30,
    days: [1, 2, 3, 4, 5],
  });
});

test("intervals, one-offs and schedules Novogent cannot say", () => {
  assert.deepEqual(
    toSchedule(job({ schedule: { kind: "interval", minutes: 120, display: "every 120m" } })),
    {
      kind: "every",
      minutes: 120,
    },
  );
  assert.equal(toHermesSchedule({ kind: "every", minutes: 180 }), "every 3h");
  assert.equal(toHermesSchedule({ kind: "every", minutes: 45 }), "every 45m");
  assert.deepEqual(toSchedule(job({ schedule: { kind: "cron", expr: "*/30 * * * *" } })), {
    kind: "every",
    minutes: 30,
  });

  const at = Date.parse("2026-12-05T09:30:00+03:00");
  assert.equal(toHermesSchedule({ kind: "once", at }), "2026-12-05T06:30:00+00:00");
  assert.deepEqual(
    toSchedule(
      job({
        schedule: {
          kind: "once",
          run_at: "2026-12-05T09:30:00+03:00",
          display: "once at 2026-12-05 09:30",
        },
      }),
    ),
    { kind: "once", at },
  );

  // A sixth field and the last Friday of a month are Hermes's own.
  for (const expr of ["0 9 1 * * 30", "0 9 * * L5"])
    assert.deepEqual(toSchedule(job({ schedule: { kind: "cron", expr, display: expr } })), {
      kind: "other",
      text: expr,
    });
});

test("each picked form writes a line that reads back as the same form, and other lines stay lines", () => {
  const read = (expr: string) => toSchedule(job({ schedule: { kind: "cron", expr } }));
  const forms: [When, string][] = [
    [{ kind: "times", hours: [9, 13, 17], minute: 30, days: [1, 2] }, "30 9,13,17 * * 1,2"],
    [{ kind: "month", day: 31, hour: 9, minute: 0 }, "0 9 31 * *"],
    [{ kind: "month", day: "last", hour: 9, minute: 0 }, "0 9 L * *"],
    [{ kind: "year", month: 2, day: 29, hour: 7, minute: 5 }, "5 7 29 2 *"],
    [{ kind: "cron", line: "0 9 1 * 1" }, "0 9 1 * 1"],
  ];
  for (const [when, line] of forms) {
    assert.equal(toHermesSchedule(when), line);
    assert.deepEqual(read(line), when);
  }
  assert.deepEqual(read("0 9 * * MON-FRI"), {
    kind: "time",
    hour: 9,
    minute: 0,
    days: [1, 2, 3, 4, 5],
  });
  assert.equal(read("0 */2 * * 1-5").kind, "times");
  assert.deepEqual(read("*/45 * * * *"), { kind: "cron", line: "*/45 * * * *" });

  const bad = ["60 9 * * *", "0 9 30 2 *", "0 9 * *", "0 9 * * L5", "0 9 1 13 *", "every 5m"];
  for (const line of bad)
    assert.equal(whenSchema.safeParse({ kind: "cron", line }).success, false, line);
  const never = { kind: "year", month: 4, day: 31, hour: 9, minute: 0 };
  assert.equal(whenSchema.safeParse(never).success, false);
});

test("a Bot's routine drops Hermes's tag from its name and knows its state", () => {
  const routine = toRoutine(botId, job());
  assert.equal(routine.name, "Morning briefing");
  assert.equal(routine.botId, botId);
  assert.equal(routine.status, "on");
  assert.equal(routine.nextRunAt, Date.parse("2026-11-30T09:00:00+03:00"));
  assert.deepEqual(routine.delivery, { chat: true, channels: [] });
  assert.equal(routine.running, false);
  assert.equal(routine.lastRun, null);
  assert.equal(routine.failing, null);

  // A paused routine has no next run, even though Hermes keeps the old slot.
  const paused = toRoutine(botId, job({ enabled: false, state: "paused" }));
  assert.equal(paused.status, "paused");
  assert.equal(paused.nextRunAt, null);
  assert.equal(toRoutine(botId, job({ enabled: false, state: "completed" })).status, "done");
  assert.equal(toRoutine(botId, job({ live_execution: { id: "e1" } })).running, true);
});

test("a failing streak is one failure with its count and a reason a person can read", () => {
  const failing = toRoutine(
    botId,
    job({
      last_run_at: "2026-11-28T08:00:00+03:00",
      last_status: "error",
      last_error: "RuntimeError: model refused",
      last_failure: { at: "2026-11-28T08:00:01+03:00", detail: "RuntimeError: model refused" },
      failure_streak: 3,
    }),
  );
  assert.deepEqual(failing.failing, {
    kind: "run",
    at: Date.parse("2026-11-28T08:00:01+03:00"),
    times: 3,
    reason: "model refused",
  });
  assert.deepEqual(failing.lastRun, {
    at: Date.parse("2026-11-28T08:00:00+03:00"),
    outcome: "failed",
  });

  const refused = job({
    last_status: "error",
    last_run_at: "2026-07-26T09:00:00Z",
    last_error:
      "RuntimeError: Every tool call in this run was refused before it ran (by a plugin).",
  });
  const drafted = (heldAt: number) =>
    toRoutine(
      botId,
      refused,
      undefined,
      new Map([
        [`${botId}\n${refused.id}`, { result: "card", reportsTo: null, report: null, heldAt }],
      ]),
    );
  const ended = Date.parse("2026-07-26T09:00:00Z");
  assert.equal(drafted(ended - 5000).failing, null, "its send waits as a draft");
  assert.equal(drafted(ended - 5000).lastRun?.outcome, "ok");
  assert.equal(drafted(ended - 24 * 60 * 60_000).failing?.kind, "run", "an earlier run's draft");
  const undelivered = toRoutine(
    botId,
    job({
      last_run_at: "2026-11-28T08:00:00+03:00",
      last_status: "delivery_failed",
      last_delivery_error: "chat gone",
    }),
  );
  assert.equal(undelivered.failing?.kind, "delivery");
  assert.equal(undelivered.failing?.reason, "chat gone");

  // A recovered routine keeps Hermes's sticky last failure, but is not failing any more.
  const healed = toRoutine(
    botId,
    job({
      last_run_at: "2026-11-29T08:00:00+03:00",
      last_status: "ok",
      last_failure: { at: "x", detail: "old" },
    }),
  );
  assert.equal(healed.failing, null);
  assert.equal(healed.lastRun?.outcome, "ok");
});

test("results reach the chat through the Bot's own Bot Chat, and connected platforms are channels", () => {
  assert.deepEqual(toRoutine(botId, job({ deliver: "bot-chat:ada,telegram" })).delivery, {
    chat: true,
    channels: ["telegram"],
  });
  assert.deepEqual(toRoutine(botId, job({ deliver: "local" })).delivery, {
    chat: false,
    channels: [],
  });
  assert.equal(toRoutine(botId, job({ deliver: "local" })).result, "card");
  assert.equal(toRoutine(botId, job({ deliver: "bot-chat:ada,telegram" })).result, "review");
  assert.equal(
    toRoutine(
      botId,
      job({ deliver: "local" }),
      undefined,
      new Map([[`${botId}\n${job().id}`, { result: "list", reportsTo: null, report: null }]]),
    ).result,
    "list",
  );
  assert.deepEqual(toRoutine(botId, job({ deliver: ["bot-chat", "discord"] })).delivery, {
    chat: true,
    channels: ["discord"],
  });
  assert.deepEqual(toRoutine(botId, job({ deliver: "bot-chat:bora" })).delivery, {
    chat: false,
    channels: [],
  });
});

const run = (fields: Partial<hermesRoutines.CronRun>): hermesRoutines.CronRun => ({
  id: "local-1",
  startedAt: 1795902301.16,
  endedAt: 1795902302.41,
  running: false,
  endReason: "cron_complete",
  output: "Rain after 3 pm.",
  cut: false,
  turnError: null,
  failure: null,
  usedTools: true,
  summary: null,
  outcome: null,
  delivery: null,
  dueAt: null,
  ...fields,
});

test("a missed, a stopped and an undelivered run have words of their own, and a late one its due time", () => {
  const due = 1795802302;
  const missed = toRun(
    run({ summary: "MISSED · missed ×3 (skipped, catch-up off)", output: null, dueAt: due }),
  );
  assert.deepEqual(
    [missed.outcome, missed.times, missed.dueAt, missed.reason],
    ["missed", 3, due * 1000, null],
  );
  assert.equal(toRun(run({ outcome: "cancelled", output: "Half" })).outcome, "stopped");
  assert.equal(toRun(run({ summary: "CANCELLED · by user", output: null })).outcome, "stopped");
  const undelivered = toRun(run({ outcome: "completed", delivery: "failed" }));
  assert.deepEqual([undelivered.outcome, undelivered.output], ["undelivered", "Rain after 3 pm."]);

  assert.equal(toRun(run({ dueAt: 1795898701 })).dueAt, 1795898701000);
  assert.equal(toRun(run({ dueAt: 1795902241 })).dueAt, undefined);
});

test("a run cut at its step limit keeps how far it came and never reads as done or quiet", () => {
  const cut = toRun(run({ cut: true, outcome: "completed", output: "Three of ten offers read." }));
  assert.deepEqual([cut.outcome, cut.output], ["cut", "Three of ten offers read."]);
  const silent = toRun(run({ cut: true, output: "[SILENT]" }));
  assert.deepEqual([silent.outcome, silent.output], ["cut", null]);
  assert.equal(toRun(run({ cut: true, turnError: "Signed out" })).outcome, "failed");
});

test("a run whose check let the Bot sleep is skipped, and a script's own words are its result", () => {
  const document = "# Cron Job: Check **Job ID:** a1 **Run Time:** 2026-11-27 09:00:00";
  const asleep = `${document} Script gate returned \`wakeAgent=false\``;
  assert.equal(toRun(run({ summary: asleep, output: asleep })).outcome, "skipped");
  assert.equal(toRun(run({ summary: "Disk 80 %", output: "Disk 80 %" })).outcome, "ok");
});

test("a run says how it went: a result, nothing to report, a failure or still running", () => {
  const ok = toRun(run({}));
  assert.equal(ok.outcome, "ok");
  assert.equal(ok.output, "Rain after 3 pm.");
  assert.equal(ok.startedAt, 1795902301160);

  assert.equal(toRun(run({ output: "[SILENT]" })).outcome, "quiet");
  assert.equal(toRun(run({ output: "`[SILENT]`" })).outcome, "quiet");
  assert.equal(toRun(run({ output: "Nothing [SILENT] here, but a real answer" })).outcome, "ok");

  const marked = toRun(run({ output: "[CRON_FAILURE]\nThe helper could not log in." }));
  assert.deepEqual(
    [marked.outcome, marked.reason, marked.output],
    ["failed", "The helper could not log in.", null],
  );
  assert.equal(toRun(run({ turnError: "provider refused" })).reason, "provider refused");
  assert.equal(
    toRun(run({ output: null, endReason: "cron_incomplete_no_output" })).outcome,
    "failed",
  );
  assert.equal(toRun(run({ running: true, endedAt: null, output: null })).outcome, "running");

  const script = toRun(run({ summary: "FAILED · exit 2", output: null }));
  assert.deepEqual([script.outcome, script.reason], ["failed", "exit 2"]);
});

const blueprint = (
  fields: unknown[],
  schedule = "{minute} {hour} * * {dow}",
): hermesRoutines.Blueprint =>
  hermesRoutines.blueprintSchema.parse({
    key: "news-digest",
    title: "Topic news digest",
    description: "A recurring digest on a topic.",
    schedule,
    scheduleHuman: "daily at 18:00",
    fields,
  });

const deliverField = {
  name: "deliver",
  type: "enum",
  label: "Where to deliver?",
  default: "origin",
  options: ["origin", "local"],
};

test("a blueprint becomes a preset: its own fields, its time and which days to pick", () => {
  const news = blueprint([
    {
      name: "topic",
      type: "text",
      label: "What topic?",
      default: "AI and technology",
      options: [],
    },
    { name: "time", type: "time", label: "What time?", default: "18:00", options: [] },
    {
      name: "recurrence",
      type: "weekdays",
      label: "Repeat on",
      default: "weekdays",
      options: ["everyday", "weekdays", "weekends"],
    },
    {
      name: "count",
      type: "enum",
      label: "How many bullets?",
      default: "5",
      options: ["3", "5", "8"],
    },
    deliverField,
  ]);
  const preset = toPreset(news);
  assert.deepEqual(
    preset.fields.map((f) => [f.name, f.kind, f.default]),
    [
      ["topic", "text", "AI and technology"],
      ["count", "choice", "5"],
    ],
  );
  assert.deepEqual(preset.time, { hour: 18, minute: 0 });
  assert.equal(preset.days, "any");
  assert.deepEqual(preset.defaultDays, [1, 2, 3, 4, 5]);

  const weekly = toPreset(
    blueprint([
      { name: "time", type: "time", label: "What time?", default: "17:00", options: [] },
      {
        name: "day",
        type: "enum",
        label: "Which day?",
        default: "sunday",
        options: ["sunday", "monday", "friday", "saturday"],
      },
      deliverField,
    ]),
  );
  assert.equal(weekly.days, "one");
  assert.deepEqual(weekly.defaultDays, [0]);

  const workday = toPreset(
    blueprint(
      [{ name: "time", type: "time", label: "t", default: "09:00", options: [] }],
      "{minute} {hour} * * 1-5",
    ),
  );
  assert.deepEqual(workday.defaultDays, [1, 2, 3, 4, 5]);
});

test("the person's picks fill the blueprint's slots; what a slot cannot say is left to the schedule", () => {
  const news = blueprint([
    { name: "topic", type: "text", label: "What topic?", default: "AI", options: [] },
    { name: "time", type: "time", label: "What time?", default: "18:00", options: [] },
    { name: "recurrence", type: "weekdays", label: "Repeat on", default: "weekdays", options: [] },
    deliverField,
  ]);
  assert.deepEqual(
    blueprintValues(news, {
      values: { topic: "Solar power", stray: "ignored" },
      when: { kind: "time", hour: 7, minute: 5, days: [0, 6] },
      deliver: "bot-chat:ada",
    }),
    { topic: "Solar power", time: "07:05", recurrence: "weekends", deliver: "bot-chat:ada" },
  );
  // Monday, Wednesday and Friday have no Hermes preset: the slot keeps its default, the schedule says it.
  assert.equal(
    blueprintValues(news, {
      values: {},
      when: { kind: "time", hour: 7, minute: 0, days: [1, 3, 5] },
      deliver: "x",
    }).recurrence,
    "weekdays",
  );

  const weekly = blueprint([
    { name: "time", type: "time", label: "t", default: "17:00", options: [] },
    {
      name: "day",
      type: "enum",
      label: "d",
      default: "sunday",
      options: ["sunday", "monday", "friday", "saturday"],
    },
  ]);
  assert.equal(
    blueprintValues(weekly, {
      values: {},
      when: { kind: "time", hour: 9, minute: 0, days: [5] },
      deliver: "x",
    }).day,
    "friday",
  );
  assert.equal(
    blueprintValues(weekly, {
      values: {},
      when: { kind: "time", hour: 9, minute: 0, days: [2] },
      deliver: "x",
    }).day,
    "sunday",
  );
});

test("a routine's own model and thinking level read back, and the Bot's own clears the pins", () => {
  const pinned = toRoutine(
    botId,
    job({ model: "claude-sonnet-5-5", provider: "anthropic", reasoning_effort: "high" }),
  );
  assert.deepEqual(pinned.model, { service: "anthropic", model: "claude-sonnet-5-5" });
  assert.equal(pinned.thinking, "deep");
  assert.deepEqual(pinFields({ model: pinned.model, thinking: "quick" }), {
    model: "claude-sonnet-5-5",
    provider: "anthropic",
    reasoning_effort: "low",
  });

  const own = toRoutine(botId, job());
  assert.equal(own.model, null);
  assert.equal(own.thinking, "auto");
  assert.deepEqual(pinFields({ model: null, thinking: "auto" }), {
    model: "",
    provider: "",
    reasoning_effort: "",
  });
});

test("a result mode becomes Hermes's delivery: the Bot Chat only for a routine the Bot reviews", () => {
  assert.equal(deliverTo("ada", [], "card"), "local");
  assert.equal(deliverTo("ada", [], "list"), "local");
  assert.equal(deliverTo("ada", ["telegram", "telegram"], "card"), "telegram");
  assert.equal(deliverTo("ada", ["telegram"], "review"), "bot-chat:ada,telegram");
});

async function namesakes(t: TestContext) {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  const home = await installations.attachRemote(connect());
  const [first, other] = await roster();
  assert.ok(first && other && first.id !== other.id);
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  const writes: string[] = [];
  let running = true;
  for (const [hub, label, at] of [
    [primary, "First", 1],
    [second, "Second", 2],
  ] as const) {
    let active = true;
    let removed = false;
    const current = () =>
      job({ profile: "default", id: "shared", name: label, deliver: "local", enabled: active });
    hub.api.request = async (method, path, input) => {
      if (path === "/api/status")
        return input.schema.parse({ version: "1.0.7", gateway_running: running });
      assert.equal(input.profile ?? input.query?.profile, "default");
      if (method !== "GET") writes.push(label + " " + method + " " + path);
      switch (path) {
        case "/api/cron/jobs":
          return input.schema.parse(removed ? [] : [current()]);
        case "/api/webhooks":
          return input.schema.parse({
            subscriptions: [
              {
                name: "default-shared",
                description: "Starts routine shared of default (Novogent)",
                signature: "github",
                secret_set: true,
                enabled: true,
                events: [],
              },
            ],
          });
        case "/api/cron/jobs/shared/runs":
          return input.schema.parse({
            runs: [{ id: "same", preview: label, started_at: at, ended_at: at + 1 }],
          });
        case "/api/cron/jobs/shared/pause":
          active = false;
          return input.schema.parse(current());
        case "/api/cron/jobs/shared/resume":
          active = true;
          return input.schema.parse(current());
        case "/api/cron/jobs/shared":
          if (method === "DELETE") removed = true;
          return input.schema.parse(current());
        case "/api/cron/jobs/shared/trigger":
        case "/api/webhooks/default-shared":
          return input.schema.parse({ ok: true });
        default:
          throw new Error("Unexpected routine request");
      }
    };
  }
  const target = { botId: other.id, routineId: "shared" };
  const all = () => call(routinesRouter.all, undefined, { context });
  return {
    context,
    home,
    first,
    other,
    writes,
    target,
    all,
    connect,
    scheduler(on: boolean) {
      running = on;
    },
  };
}

test("the same job and run IDs on two homes retain their own results, history and writes", async (t) => {
  const { context, first, other, writes, target, all } = await namesakes(t);
  const changed = await call(routinesRouter.update, { ...target, result: "list" }, { context });
  assert.equal(changed.botId, other.id);
  assert.equal(changed.result, "list");
  await call(routinesRouter.setOn, { ...target, on: false }, { context });
  const listed = await all();
  assert.deepEqual(listed.offline, []);
  assert.equal(listed.scheduler.running, true);
  assert.deepEqual(
    listed.routines.map((item) => [item.botId, item.id, item.result, item.status]),
    [
      [first.id, "shared", "card", "on"],
      [other.id, "shared", "list", "paused"],
    ],
  );
  const recent = await call(routinesRouter.recentRuns, {}, { context });
  assert.deepEqual(
    recent.map((item) => [item.botId, item.routineId, item.id, item.output, item.result]),
    [
      [other.id, "shared", "same", "Second", "list"],
      [first.id, "shared", "same", "First", "card"],
    ],
  );
  assert.deepEqual(
    await call(routinesRouter.recentRuns, { limit: 1 }, { context }),
    recent.slice(0, 1),
  );
  const runs = await call(routinesRouter.runs, target, { context });
  assert.deepEqual(
    runs.map((run) => run.output),
    ["Second"],
  );
  await call(routinesRouter.runNow, target, { context });
  await call(routinesRouter.remove, target, { context });
  assert.deepEqual(writes, [
    "Second PUT /api/cron/jobs/shared",
    "Second POST /api/cron/jobs/shared/pause",
    "Second POST /api/cron/jobs/shared/resume",
    "Second POST /api/cron/jobs/shared/trigger",
    "Second DELETE /api/cron/jobs/shared",
    "Second DELETE /api/webhooks/default-shared",
  ]);
  assert.deepEqual(
    (await all()).routines.map((item) => item.botId),
    [first.id],
  );
  await assert.rejects(call(routinesRouter.runNow, target, { context }), { code: "NOT_FOUND" });
  assert.equal(writes.length, 6);
});

test("an offline scheduler leaves the other home visible and never replays a run on reconnect", async (t) => {
  const { context, home, first, other, writes, target, all, connect, scheduler } =
    await namesakes(t);
  await context.installations.disconnect(home);
  const listed = await all();
  assert.deepEqual(listed.offline, [other.id]);
  assert.equal(listed.scheduler.running, true);
  scheduler(false);
  const mixed = await all();
  assert.equal(mixed.scheduler.running, false);
  assert.deepEqual(mixed.offline, [other.id]);
  scheduler(true);
  assert.deepEqual(
    listed.routines.map((item) => item.botId),
    [first.id],
  );
  assert.deepEqual(await call(routinesRouter.list, { botId: other.id }, { context }), {
    routines: [],
    scheduler: { running: true },
    offline: [other.id],
  });
  const recent = await call(routinesRouter.recentRuns, {}, { context });
  assert.deepEqual(
    recent.map((item) => item.botId),
    [first.id],
  );
  await assert.rejects(call(routinesRouter.runNow, target, { context }), {
    code: "SERVICE_UNAVAILABLE",
  });
  await context.installations.attachRemote(connect(), home);
  const restored = await all();
  assert.deepEqual(restored.offline, []);
  assert.equal(restored.scheduler.running, true);
  assert.deepEqual(
    restored.routines.map((item) => item.botId),
    [first.id, other.id],
  );
  assert.deepEqual(writes, []);
});
