import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesApiError, hermesUpdater, type HermesHub } from "@novogent/hermes";
import type { InstallState } from "@novogent/installer";
import { call, ORPCError } from "@orpc/server";

import { testPerson } from "./access/access.fixtures";
import type { Context } from "./context";
import {
  cancelUpdate,
  followUpdate,
  stopWorkForUpdate,
  updateHermes,
  updateInfo,
} from "./hermes-update";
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

function installation(folder: string) {
  mkdirSync(join(folder, "current"), { recursive: true });
  const state: InstallState = {
    schema: 1,
    version: "0.0.1",
    language: "en",
    port: 5841,
    workspace: join(folder, "workspace"),
    hermes: {
      mode: "separate",
      bin: join(folder, "unused"),
      agentDir: join(folder, "unused"),
      home: join(folder, "hermes"),
      lockDir: join(folder, "hermes-locks"),
      version: null,
    },
    node: { source: "system", folder, version: "24.0.0" },
    access: { kind: "local" },
    service: "none",
    gatewayService: false,
    installedAt: "2026-12-01",
    updatedAt: "2026-12-01",
  };
  writeFileSync(join(folder, "install.json"), JSON.stringify(state));
  return folder;
}

test("starts, followers and choices stay with their installation and original update", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "novogent-updates-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const first = installation(join(root, "first"));
  const second = installation(join(root, "second"));
  const alias = join(root, "alias");
  symlinkSync(first, alias, process.platform === "win32" ? "junction" : "dir");
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const check = { update_available: true, can_apply: true };
  const a = hermes({ check, start: started, runs: [{ running: false, cancelled: true }] });
  const otherAction = "b".repeat(32);
  const b = hermes({
    check,
    start: { ...started, action_id: otherAction },
    runs: [{ running: false, exit_code: 1, lines: ["Second stopped"] }],
  });
  const here = { installation: first, hermes: async () => a.hub };
  const there = { installation: second, hermes: async () => b.hub };
  const options = { start: true, language: "en", untested: true } as const;
  const opening = Promise.withResolvers<HermesHub>();
  const owner = followUpdate({ ...here, hermes: () => opening.promise }, options, undefined);
  const initial = await owner.next();
  assert.ok(
    !initial.done && initial.value.type === "progress" && initial.value.phase === "starting",
  );
  const same = followUpdate({ ...here, installation: alias }, options, undefined);
  assert.deepEqual(await same.next(), initial);
  assert.equal((await updateInfo(here)).updating, true);
  assert.equal((await updateInfo(there)).updating, false);
  const absent = followUpdate(there, { ...options, start: false }, undefined);
  assert.equal((await absent.next()).done, true);
  assert.equal(await cancelUpdate(there), false);
  assert.equal(await stopWorkForUpdate(there), false);

  const cancel = cancelUpdate(here);
  const separate = followUpdate(there, options, undefined);
  assert.deepEqual(await separate.next(), initial);
  assert.equal(await stopWorkForUpdate(there), true);
  opening.resolve(a.hub);
  assert.equal(await cancel, true);
  assert.equal(await cancelUpdate({ ...here, hermes: there.hermes }), false);
  assert.deepEqual(
    a.calls.filter((call) => call.body).map((call) => call.body),
    [{}, { action_id: ACTION }],
  );
  assert.deepEqual(
    b.calls.filter((call) => call.body).map((call) => call.body),
    [{}, { escalate: true, action_id: otherAction }],
  );

  const checking = Promise.withResolvers<void>();
  const delayed = Promise.withResolvers<HermesHub>();
  const stale = cancelUpdate({
    ...here,
    hermes: () => {
      checking.resolve();
      return delayed.promise;
    },
  });
  await checking.promise;
  t.mock.timers.tick(1_500);
  assert.deepEqual((await owner.next()).value, { type: "cancelled" });
  assert.deepEqual((await same.next()).value, { type: "cancelled" });
  assert.deepEqual((await separate.next()).value, {
    type: "failed",
    problem: "failed",
    message: "Second stopped",
  });
  for (const stream of [owner, same, separate]) assert.equal((await stream.next()).done, true);
  assert.equal((await updateInfo(here)).updating, false);
  const replacement = followUpdate(here, options, undefined);
  assert.deepEqual(await replacement.next(), initial);
  delayed.resolve(a.hub);
  assert.equal(await stale, false);
  assert.equal(a.calls.filter(({ path }) => path.endsWith("/cancel")).length, 1);
  t.mock.timers.tick(1_500);
  assert.deepEqual((await replacement.next()).value, { type: "cancelled" });
  assert.equal((await replacement.next()).done, true);
});

test("a Hermes this Novogent was not tested with is offered as such and installs only when accepted", async (t) => {
  const root = mkdtempSync(join(tmpdir(), "novogent-updates-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const { hub, calls } = hermes({
    check: {
      update_available: true,
      can_apply: true,
      current_version: "98.0.0",
      source_version: "99.0.0",
    },
    start: { ok: false, message: "Hermes was asked" },
  });
  Object.assign(hub, { install: { bin: "", agentDir: root, version: "98.0.0" } });
  const here = { installation: installation(join(root, "home")), hermes: async () => hub };
  const info = await updateInfo(here);
  assert.deepEqual([info.target, info.tested], ["99.0.0", false]);
  assert.deepEqual(info.untested, { checked: false, affected: [] }, "nothing there to check");

  const ending = async (untested?: boolean) => {
    let last: HermesUpdateEvent | undefined;
    for await (const event of followUpdate(
      here,
      { language: "en", start: true, untested },
      undefined,
    ))
      last = event;
    return last;
  };
  assert.deepEqual(await ending(), { type: "failed", problem: "untested", message: null });
  assert.ok(!calls.some(({ path }) => path === "/api/hermes/update"), "Hermes was not asked");
  assert.deepEqual(await ending(true), {
    type: "failed",
    problem: "refused",
    message: "Hermes was asked",
  });
});

let store: TestDatabase;
let people: Record<"owner" | "member", Session>;
beforeEach(async () => {
  store = createTestDatabase();
  people = {
    owner: await testPerson(store.db, "owner", { owner: true }),
    member: await testPerson(store.db, "member"),
  };
});
afterEach(() => store.close());

function context(superadmin: boolean, answers: Answers): Context & { reached: () => number } {
  let reached = 0;
  const { hub } = hermes(answers);
  return {
    session: superadmin ? people.owner : people.member,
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
    check: {
      update_available: true,
      can_apply: true,
      current_version: "1.0.5",
      source_version: "1.1.0",
      behind: 12,
    },
  });
  assert.deepEqual(await call(appRouter.settings.hermesUpdate, undefined, { context: here }), {
    current: "1.0.5",
    available: true,
    behind: 12,
    target: "1.1.0",
    tested: true,
    untested: null,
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
