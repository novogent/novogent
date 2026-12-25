import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { botAction } from "@novogent/db/schema/actions";
import { user } from "@novogent/db/schema/auth";
import { carryOn } from "@novogent/db/schema/carry-on";
import { auditEntry } from "@novogent/db/schema/company";
import { createTestDatabase } from "@novogent/db/testing";
import type { routines as hermesRoutines } from "@novogent/hermes";

import { BindingError } from "../company/bindings";
import type { RepairCheck } from "../schemas/repairs";
import type { Routine } from "../schemas/routines";
import { EQUAL_FAILURES, RepairDesk, type WaitingSources } from "./desk";
import { noteConnected, routineWaits } from "./holds";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const BOT = "ada";

type Told = Parameters<WaitingSources["tell"]>[1];
type Failure = hermesRoutines.CronRun["failure"];

/** One Bot in a Hermes that keeps its routines in memory, and a clock the looks go by. */
async function setup(t: TestContext) {
  const { db, close } = createTestDatabase();
  t.after(close);
  await db
    .insert(user)
    .values({ id: "owner", name: "Owner", email: "owner@example.test", superadmin: true });
  let now = Date.UTC(2026, 0, 5, 9);
  const jobs = new Map<string, { routine: Routine; on: boolean; failure: Failure }>();
  const told: Told[] = [];
  const switched: string[] = [];
  const started: string[] = [];
  const world = {
    connection: "ok" as "ok" | "signIn",
    account: "refused" as RepairCheck,
    readable: true,
    /** What differs in the Bot's account, and whether the Bot was deleted. */
    own: {} as { service?: string; name?: string },
    gone: false,
    /** What the owners' limit holds, and the starts it refused. */
    waiting: new Map<string, Date | null>(),
    refused: new Map<string, Date>(),
  };
  const listed = async () => {
    const waits = await routineWaits(db);
    return [...jobs.values()].map(({ routine, on }): Routine => {
      const wait = on ? undefined : waits.get(`${BOT}\n${routine.id}`);
      return {
        ...routine,
        status: on || (wait && wait.cause !== "failures") ? "on" : "paused",
        nextRunAt: on ? routine.nextRunAt : null,
        ...(wait ? { waits: wait } : {}),
      };
    });
  };
  const readable = () => {
    if (!world.readable) throw new Error("out of reach");
  };
  const desk = new RepairDesk({
    db,
    now: () => now,
    routines: async () => ({ routines: await listed(), offline: [] }),
    bots: async () => (world.gone ? [] : [BOT]),
    installation: async () => {
      if (world.gone) throw new BindingError("removed");
      return "home";
    },
    latest: async (_botId, id) => {
      const job = jobs.get(id);
      const at = job?.routine.lastRun?.at;
      if (!job || at === undefined) return null;
      return {
        id: `${id}-${at}`,
        startedAt: at / 1000,
        endedAt: at / 1000,
        running: false,
        endReason: null,
        output: null,
        turnError: null,
        failure: job.failure,
        usedTools: true,
        summary: null,
        outcome: null,
        delivery: null,
        dueAt: null,
      };
    },
    account: async () => {
      readable();
      return {
        service: "openai",
        aliases: [],
        name: "OpenAI",
        model: "m",
        signInExpired: false,
        backups: [],
        ...world.own,
      };
    },
    tryAccount: async () => world.account,
    connections: async () => {
      readable();
      return [{ name: "gmail", state: world.connection }];
    },
    tryConnection: async () => "unknown",
    allowance: async () => ({ since: now, bots: world.waiting }),
    refusedSince: async () => world.refused,
    plan: async () => null,
    mayStart: async () => true,
    async setRoutine(_botId, id, on, skipMissed) {
      const job = jobs.get(id) ?? assert.fail(id);
      job.on = on;
      switched.push(`${id} ${on ? "on" : "off"}${skipMissed ? " later" : ""}`);
    },
    runNow: async (_botId, id) => void started.push(id),
    waitingCards: async () => [],
    park: async () => true,
    release: async () => undefined,
    tell: (_eventId, fact) => void told.push(fact),
    botName: async () => "Ada",
    log: (line) => assert.fail(line),
  });
  const add = (id: string, name: string) =>
    jobs.set(id, {
      on: true,
      failure: null,
      routine: {
        id,
        botId: BOT,
        name,
        instruction: "Look at the mail",
        schedule: { kind: "other", text: "0 9 * * *" },
        scheduleText: "0 9 * * *",
        timezone: null,
        status: "on",
        running: false,
        nextRunAt: now + 60 * MINUTE,
        lastRun: null,
        failing: null,
        delivery: { chat: false, channels: [] },
        result: "card",
        reportsTo: null,
        report: null,
        check: null,
        watch: null,
        onlyAfterChanges: false,
        ifMissed: "run",
        remembers: false,
        startsFrom: null,
        createdAt: null,
        review: null,
        model: null,
        thinking: "auto",
      },
    });
  /** The routine ran just now; a failure says why. */
  const ran = (id: string, reason?: string, failure: Failure = null) => {
    const job = jobs.get(id) ?? assert.fail(id);
    job.failure = failure;
    Object.assign(job.routine, {
      nextRunAt: now + DAY,
      lastRun: { at: now, outcome: reason ? "failed" : "ok" },
      failing: reason ? { kind: "run", at: now, times: 1, reason } : null,
    });
  };
  const later = async (ms: number) => {
    now += ms;
    await desk.look();
  };
  return { db, desk, jobs, world, told, switched, started, add, ran, later, now: () => now };
}

test("a refused key stops every routine with one note, and each runs once after a good check", async (t) => {
  const w = await setup(t);
  for (let i = 0; i < 10; i += 1) w.add(`r${i}`, `Routine ${i}`);
  w.ran("r0", "Invalid key", {
    layer: "provider",
    code: "auth_permanent",
    signsIn: false,
    provider: "openai",
  });
  await w.later(MINUTE);
  assert.equal(w.told.length, 1);
  assert.ok(w.told[0]?.kind === "repair" && w.told[0].cause === "key");
  assert.equal(w.switched.filter((line) => line.endsWith("off")).length, 10);

  await w.later(2 * DAY);
  assert.equal(w.told.length, 1);
  const [open] = await w.desk.list("owner");
  assert.ok(open);
  assert.equal(await w.desk.checkAgain(open.id), "refused");
  assert.equal(w.switched.length, 10);

  w.world.account = "works";
  assert.equal(await w.desk.checkAgain(open.id), "works");
  // Hermes makes up the run that passed itself, so none is started beside it.
  assert.deepEqual(
    w.switched.slice(10).toSorted(),
    Array.from({ length: 10 }, (_, i) => `r${i} on`),
  );
  assert.deepEqual(w.started, []);
  assert.deepEqual(await w.desk.list("owner"), []);
});

test("one lost sign-in is one item for whoever connected it, told twice at most, gone once it works", async (t) => {
  const w = await setup(t);
  w.add("brief", "Morning brief");
  w.add("follow", "Follow-ups");
  await noteConnected(w.db, { botId: BOT, name: "gmail", userId: "owner" });
  for (const id of ["brief", "follow"]) {
    w.ran(id);
    await w.db.insert(botAction).values({
      id,
      botId: BOT,
      tool: "mcp__gmail__search",
      outcome: "ok",
      summary: "",
      durationMs: 1,
      session: `${id}-${w.now()}`,
    });
  }
  await w.later(MINUTE);
  assert.deepEqual(w.told, []);

  // The sign-in was noted on the real clock, which is past the desk's own.
  w.world.connection = "signIn";
  await w.later(Date.now() - w.now() + DAY);
  await w.later(DAY);
  assert.equal(w.told.length, 1);
  const [note] = w.told;
  assert.ok(note?.kind === "repair");
  assert.equal(note.forUser, "owner");
  assert.deepEqual(note.waits.toSorted(), ["Follow-ups", "Morning brief"]);
  const [open] = await w.desk.list("owner");
  assert.deepEqual([open?.cause, open?.routines.length, open?.fixed], ["signIn", 2, false]);

  await w.later(3 * DAY);
  await w.later(3 * DAY);
  assert.equal(w.told.length, 2);

  w.world.connection = "ok";
  await w.later(DAY);
  assert.equal(w.told.length, 2);
  assert.deepEqual(await w.desk.list("owner"), []);
  assert.equal(w.switched.filter((line) => line.endsWith(" on")).length, 2);
});

test("a routine whose app could not be read three times in a row is paused with one note", async (t) => {
  const w = await setup(t);
  w.add("r", "File invoices");
  const { routine } = w.jobs.get("r") ?? assert.fail("r");
  routine.startTrouble = { cause: "signIn", times: 2, at: w.now() };
  await w.later(MINUTE);
  assert.deepEqual(w.switched, []);
  routine.startTrouble = { cause: "signIn", times: 3, at: w.now() };
  await w.later(MINUTE);
  await w.later(MINUTE);
  assert.deepEqual(w.switched, ["r off"]);
  assert.deepEqual(
    w.told.map((fact) => fact.kind === "routineFailed" && fact.paused),
    [3],
  );
});

test("a routine is paused after five equal failures, and another cause starts the count again", async (t) => {
  const w = await setup(t);
  w.add("r1", "Stock check");
  const fails = async (reason: string) => {
    w.ran("r1", reason);
    await w.later(DAY - MINUTE);
  };
  for (let i = 1; i < EQUAL_FAILURES; i += 1) await fails(`Exit code ${i}`);
  await fails("No such file");
  assert.deepEqual(w.switched, []);
  for (let i = 1; i < EQUAL_FAILURES; i += 1) await fails("No such file");
  assert.deepEqual(w.switched, ["r1 off"]);
  assert.deepEqual(
    w.told.map((fact) => fact.kind === "routineFailed" && fact.paused),
    [EQUAL_FAILURES],
  );
  const [entry] = await w.db.select().from(auditEntry);
  assert.deepEqual([entry?.subject, entry?.subjectId], ["routine", `${BOT}/r1`]);

  assert.equal((await w.desk.personActs(BOT, "r1", "on")).held, true);
  assert.equal((await routineWaits(w.db)).size, 0);
});

test("a Bot without an account asks for one, and its routine goes on once there is one", async (t) => {
  const w = await setup(t);
  w.add("r1", "Stock check");
  w.world.own = { service: "", name: "" };
  w.ran("r1", "[blocked_config] provider credential missing: No provider is set up");
  await w.later(MINUTE);
  assert.deepEqual(
    w.told.map((fact) => fact.kind === "repair" && fact.cause),
    ["none"],
  );
  assert.deepEqual(w.switched, ["r1 off"]);
  // Its next run is tomorrow, at its own time.
  assert.equal(await w.desk.skip(BOT, "r1", true), false);

  w.world.own = {};
  await w.later(MINUTE);
  assert.deepEqual(w.switched, ["r1 off", "r1 on"]);
  const [offer] = await w.desk.list("owner");
  assert.deepEqual([offer?.fixed, offer?.routines.length], [true, 1]);
});

test("a deleted Bot's lost sign-in waits for nobody", async (t) => {
  const w = await setup(t);
  w.world.connection = "signIn";
  await w.later(MINUTE);
  assert.equal((await w.desk.list("owner")).length, 1);
  w.world.gone = true;
  await w.later(DAY);
  assert.deepEqual(await w.desk.list("owner"), []);
});

test("nothing waits while Hermes cannot say how the account and the connections stand", async (t) => {
  const w = await setup(t);
  w.add("r1", "Stock check");
  w.world.readable = false;
  w.world.connection = "signIn";
  await w.later(MINUTE);
  await w.later(DAY);
  assert.deepEqual([w.switched, w.told], [[], []]);
});

test("a routine past the owners' limit waits, and the run it refused happens once afterwards", async (t) => {
  const w = await setup(t);
  w.add("r1", "Price check");
  w.add("r2", "News");
  w.world.waiting.set(BOT, null);
  w.world.refused.set(`${BOT}\nroutine\nr1`, new Date(w.now()));
  await w.later(MINUTE);
  assert.deepEqual(w.switched.toSorted(), ["r1 off", "r2 off"]);
  assert.equal((await routineWaits(w.db)).get(`${BOT}\nr1`)?.cause, "allowance");
  w.world.waiting.clear();
  await w.later(MINUTE);
  assert.deepEqual(w.switched.slice(2).toSorted(), ["r1 on later", "r2 on"]);
  assert.deepEqual(w.started, ["r1"]);
});

test("a run due before the limit ends waits for it, and one a person skipped is left out", async (t) => {
  const w = await setup(t);
  w.add("r1", "Stock check");
  w.add("r2", "News");
  await w.db.insert(carryOn).values({
    chat: BOT,
    id: "stopped",
    botId: BOT,
    userId: "owner",
    state: "waiting",
    reason: "limit",
    dueAt: new Date(w.now() + 2 * 60 * MINUTE),
  });
  await w.later(MINUTE);
  assert.deepEqual(w.switched.toSorted(), ["r1 off", "r2 off"]);
  assert.equal(await w.desk.skip(BOT, "r2", true), true);
  await w.later(3 * 60 * MINUTE);
  assert.deepEqual(w.switched.slice(2).toSorted(), ["r1 on", "r2 on later"]);
  assert.deepEqual(w.told, []);
});
