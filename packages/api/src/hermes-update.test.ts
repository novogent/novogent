import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesApiError, hermesUpdater, type HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "./context";
import { updateHermes } from "./hermes-update";
import { appRouter } from "./routers/index";
import type { HermesUpdateEvent } from "./schemas/settings";

// Hermes's update as the server follows it, against a stand-in for Hermes's update routes that
// answers as the installed Hermes does: it waits for the Bots' work, then updates or fails or is
// cancelled, and only the company's owner may ask for any of it.

const ACTION = "0123456789abcdef0123456789abcdef";

interface Answers {
  check?: unknown;
  start?: unknown;
  /** The run's state on each poll; the last one repeats. */
  runs?: unknown[];
  /** Answers a choice (stop the work, cancel) with this status instead of `{ ok: true }`. */
  refuseChoices?: number;
}

function hermes(answers: Answers) {
  const calls: { path: string; body: unknown }[] = [];
  let polled = 0;
  const request = (
    _method: string,
    path: string,
    options: { body?: unknown; schema: { parse: (raw: unknown) => unknown } },
  ) => {
    calls.push({ path, body: options.body });
    const choice =
      path === "/api/hermes/update/cancel" ||
      (path === "/api/hermes/update" && (options.body as { escalate?: boolean }).escalate);
    if (choice && answers.refuseChoices)
      return Promise.reject(
        new HermesApiError("refused", answers.refuseChoices, "Update is no longer waiting."),
      );
    const raw =
      path === "/api/hermes/update/check"
        ? answers.check
        : choice
          ? { ok: true }
          : path === "/api/hermes/update"
            ? answers.start
            : answers.runs?.[Math.min(polled++, answers.runs.length - 1)];
    if (raw === undefined) return Promise.reject(new Error(`Hermes is restarting (${path})`));
    return Promise.resolve(options.schema.parse(raw));
  };
  return { hub: { api: { request } } as unknown as HermesHub, calls };
}

const started = { ok: true, pid: 4242, name: "hermes-update", action_id: ACTION };
const header = `=== hermes-update started 2026-12-17 10:00:00 ${ACTION} ===`;

async function follow(answers: Answers, lostAfterMs = 60_000) {
  const { hub, calls } = hermes(answers);
  const events: HermesUpdateEvent[] = [];
  const fitted: (string | null)[] = [];
  const end = await updateHermes(hub, (event) => events.push(event), {
    pollMs: 1,
    lostAfterMs,
    fit: (version, note) => {
      fitted.push(version);
      return Promise.resolve({ type: "done", version, note, restarts: true });
    },
  });
  return { end, events, fitted, calls };
}

test("the update waits for the Bots' work, then Novogent fits itself to the new Hermes", async () => {
  const { end, events, fitted } = await follow({
    start: started,
    runs: [
      {
        running: true,
        lines: ["=== hermes-update started earlier ===", "old run", header, "Checking for updates"],
        waiting_for_idle: true,
        can_cancel: true,
        wait_remaining_s: 239.6,
        active_work: [
          { profile: "ada", kind: "turn", title: "Weekly report" },
          { profile: "bora", kind: "turn" },
          { profile: "ada", kind: "subagent" },
        ],
      },
      { running: true, lines: [header, "Checking for updates", "Pulling the new code"] },
      // The update restarted the API host, which has not seen the run end yet.
      undefined,
      { running: false, exit_code: null, lines: [header, "Restarting the gateways"] },
      {
        running: false,
        exit_code: 0,
        lines: [header, "Update complete"],
        receipt: { action_id: ACTION, outcome: "success", post_version: "1.0.6" },
      },
    ],
  });
  const waiting = events[0];
  assert.deepEqual(waiting, {
    type: "progress",
    phase: "waiting",
    lines: ["Checking for updates"],
    working: ["ada", "bora"],
    waitLeftS: 240,
    canCancel: true,
    canStopWork: true,
  });
  assert.equal(events[1]?.type === "progress" && events[1].phase, "updating");
  assert.deepEqual(fitted, ["1.0.6"], "Novogent fits itself once, to the version Hermes names");
  assert.deepEqual(end, { type: "done", version: "1.0.6", note: null, restarts: true });
});

test("an update Hermes refuses or that fails ends with Hermes's own words, never fitted", async () => {
  const refused = await follow({
    start: {
      ok: false,
      pid: null,
      name: "hermes-update",
      error: "docker_update_unsupported",
      message: "Hermes runs from a container image; pull the new image.",
      update_command: "",
    },
  });
  assert.deepEqual(refused.end, {
    type: "failed",
    problem: "refused",
    message: "Hermes runs from a container image; pull the new image.",
  });
  assert.equal(refused.calls.length, 1, "a refused update is not followed");

  const failed = await follow({
    start: started,
    runs: [
      {
        running: false,
        exit_code: 1,
        lines: [header, "git pull failed"],
        receipt: {
          action_id: ACTION,
          outcome: "failed",
          user_action: { step: "pull", reason: "Local changes block the update." },
        },
      },
    ],
  });
  assert.deepEqual(failed.end, {
    type: "failed",
    problem: "failed",
    message: "Local changes block the update.",
  });
  assert.deepEqual(failed.fitted, []);
});

test("a cancelled update ends as cancelled, and one that goes quiet ends as lost", async () => {
  const cancelled = await follow({
    start: started,
    runs: [{ running: false, exit_code: 1, cancelled: true, lines: [header, "Cancelled"] }],
  });
  assert.deepEqual(cancelled.end, { type: "cancelled" });

  const lost = await follow({ start: started, runs: [] }, 5);
  assert.equal(lost.end.type === "failed" && lost.end.problem, "lost");
});

test("stopping the work and cancelling name the run; a choice Hermes moved past answers false", async () => {
  const { hub, calls } = hermes({});
  assert.equal(await hermesUpdater.stopWorkAndUpdate(hub, ACTION), true);
  assert.equal(await hermesUpdater.cancelUpdate(hub, ACTION), true);
  assert.deepEqual(
    calls.map((one) => one.body),
    [{ escalate: true, action_id: ACTION }, { action_id: ACTION }],
  );
  const moved = hermes({ refuseChoices: 409 }).hub;
  assert.equal(await hermesUpdater.stopWorkAndUpdate(moved, ACTION), false);
  assert.equal(await hermesUpdater.cancelUpdate(moved, ACTION), false);
  await assert.rejects(hermesUpdater.cancelUpdate(hermes({ refuseChoices: 500 }).hub, ACTION));
});

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

function person(superadmin: boolean): Session {
  const now = new Date();
  return {
    session: {
      id: "session-1",
      createdAt: now,
      updatedAt: now,
      userId: "person-1",
      expiresAt: new Date(now.getTime() + 60_000),
      token: "not-a-real-session",
    },
    user: {
      id: "person-1",
      name: "Test person",
      email: "person@example.test",
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
      superadmin,
    },
  };
}

function context(superadmin: boolean, answers: Answers): Context & { reached: () => number } {
  let reached = 0;
  const { hub } = hermes(answers);
  return {
    session: person(superadmin),
    db: store.db,
    trustedOrigins: [],
    hermes: () => {
      reached += 1;
      return Promise.resolve(hub);
    },
    reached: () => reached,
  };
}

const code = (error: unknown) => (error instanceof ORPCError ? error.code : String(error));

test("only the company's owner sees or starts an update", async () => {
  const member = context(false, { check: { update_available: true, can_apply: true } });
  for (const ask of [
    () => call(appRouter.settings.hermesUpdate, undefined, { context: member }),
    () =>
      call(appRouter.settings.updateHermes, { language: "en", start: true }, { context: member }),
    () => call(appRouter.settings.stopWorkForHermesUpdate, undefined, { context: member }),
    () => call(appRouter.settings.cancelHermesUpdate, undefined, { context: member }),
  ])
    await assert.rejects(ask(), (error) => code(error) === "FORBIDDEN");
  assert.equal(member.reached(), 0, "refused before any Hermes call");
});

test("the owner learns who updates Hermes, and a server without an installation starts none", async () => {
  const here = context(true, {
    check: { update_available: true, can_apply: true, current_version: "1.0.5", behind: 12 },
  });
  assert.deepEqual(await call(appRouter.settings.hermesUpdate, undefined, { context: here }), {
    current: "1.0.5",
    available: true,
    behind: 12,
    way: "notInstalled",
    hermesSays: null,
    updating: false,
  });
  const elsewhere = context(true, {
    check: {
      update_available: true,
      can_apply: false,
      current_version: "1.0.5",
      message: "Pull the new container image.",
    },
  });
  const found = await call(appRouter.settings.hermesUpdate, undefined, { context: elsewhere });
  assert.equal(found.way, "elsewhere");
  assert.equal(found.hermesSays, "Pull the new container image.");

  const events = [];
  for await (const event of await call(
    appRouter.settings.updateHermes,
    { language: "en", start: true },
    { context: here },
  ))
    events.push(event);
  assert.deepEqual(events, [{ type: "failed", problem: "notInstalled", message: null }]);
});
