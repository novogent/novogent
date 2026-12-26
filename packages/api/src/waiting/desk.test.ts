import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { botAction } from "@novogent/db/schema/actions";
import { user } from "@novogent/db/schema/auth";
import { carryOn } from "@novogent/db/schema/carry-on";
import { auditEntry } from "@novogent/db/schema/company";
import { hostedAccount } from "@novogent/db/schema/waiting";
import { createTestDatabase } from "@novogent/db/testing";
import type { routines as hermesRoutines } from "@novogent/hermes";

import { BindingError } from "../company/bindings";
import type { RepairCheck } from "../schemas/repairs";
import type { Routine } from "../schemas/routines";
import { noteOpening, setWorth } from "../company/worth";
import type { AccountStand } from "./app-accounts";
import { EQUAL_FAILURES, RepairDesk, type WaitingSources } from "./desk";
import { noteConnected, routineWaits, standsStill } from "./holds";
import { onlyReads } from "./rhythm";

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
  const released: string[] = [];
  const world = {
    connection: "ok" as "ok" | "signIn",
    account: "refused" as RepairCheck,
    readable: true,
    /** What differs in the Bot's account, and whether the Bot was deleted. */
    own: {} as { service?: string; name?: string },
    gone: false,
    /** The Bot's cards that wait for a run. */
    cards: [] as string[],
    /** When the sign-in to the Bot's account ends; null when nobody knows. */
    endsAt: null as number | null,
    usedTools: true,
    /** What the owners' limit holds, and the starts it refused. */
    waiting: new Map<string, Date | null>(),
    refused: new Map<string, Date>(),
    /** The accounts at the everyday apps' service, whether it answers, and how often it was asked. */
    apps: [] as AccountStand[],
    appsAnswer: true,
    appsAsked: 0,
  };
  const listed = async () => {
    const waits = await routineWaits(db);
    return [...jobs.values()].map(({ routine, on }): Routine => {
      const wait = on ? undefined : waits.get(`${BOT}\n${routine.id}`);
      return {
        ...routine,
        status: on || (wait && !standsStill(wait)) ? "on" : "paused",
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
        output: "Three new orders",
        cut: false,
        turnError: null,
        failure: job.failure,
        usedTools: world.usedTools,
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
    signInEnds: async (_botId, services) =>
      world.endsAt !== null && services.includes("openai")
        ? [{ service: "openai", name: "OpenAI", endsAt: world.endsAt }]
        : [],
    connections: async () => {
      readable();
      return [{ name: "gmail", state: world.connection }];
    },
    tryConnection: async () => "unknown",
    async appAccounts() {
      world.appsAsked += 1;
      if (!world.appsAnswer) throw new Error("out of reach");
      return world.apps;
    },
    appSignIn: async () => ({ state: "unknown" }),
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
    waitingCards: async () => world.cards,
    park: async () => true,
    release: async (_botId, card) => void released.push(card),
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
  /** The routine ran just now and read Gmail as an everyday app. */
  const readGmail = async (id: string) => {
    ran(id);
    await db.insert(botAction).values({
      id,
      botId: BOT,
      tool: "connectors__gmail__GMAIL_FETCH_EMAILS",
      outcome: "ok",
      summary: "",
      durationMs: 1,
      session: `${id}-${now}`,
      at: new Date(now),
    });
  };
  const later = async (ms: number) => {
    now += ms;
    await desk.look();
  };
  const wait = (ms: number) => void (now += ms);
  return {
    db,
    desk,
    jobs,
    world,
    told,
    switched,
    started,
    released,
    add,
    ran,
    readGmail,
    later,
    wait,
    now: () => now,
  };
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

test("a sign-in that ends in three days is told once, holds nothing, and a new sign-in takes it back", async (t) => {
  const w = await setup(t);
  w.add("brief", "Morning brief");
  w.world.endsAt = w.now() + 3 * DAY;
  await w.later(MINUTE);
  await w.later(2 * 60 * MINUTE);
  assert.equal(w.told.length, 1);
  const [note] = w.told;
  assert.ok(note?.kind === "repair" && note.cause === "ending" && note.forOwner);
  const [open] = await w.desk.list("owner");
  assert.deepEqual([open?.cause, open?.endsAt, open?.routines], ["ending", w.world.endsAt, []]);
  assert.deepEqual(w.switched, []);

  w.world.endsAt = w.now() + 30 * DAY;
  await w.desk.accountsChanged();
  assert.deepEqual(await w.desk.list("owner"), []);
  assert.equal(w.told.length, 1);
});

test("a sign-in that is out before its date is one card, not a warning beside it", async (t) => {
  const w = await setup(t);
  w.add("brief", "Morning brief");
  w.world.endsAt = w.now() + 3 * DAY;
  await w.later(MINUTE);
  w.ran("brief", "Signed out", {
    layer: "provider",
    code: "auth_permanent",
    signsIn: true,
    provider: "openai",
  });
  await w.later(10 * MINUTE);
  await w.later(10 * MINUTE);
  const open = await w.desk.list("owner");
  assert.deepEqual(
    open.map((each) => each.cause),
    ["signIn"],
  );
});

test("nobody is told of an unknown end, nor over an account no Bot uses", async (t) => {
  const unknown = await setup(t);
  unknown.add("brief", "Morning brief");
  await unknown.later(MINUTE);
  await unknown.later(2 * 60 * MINUTE);
  assert.deepEqual(unknown.told, []);

  const unused = await setup(t);
  unused.world.endsAt = unused.now() + 3 * DAY;
  await unused.later(MINUTE);
  assert.deepEqual(unused.told, []);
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
  assert.equal(w.told.length, 0);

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

test("a lost sign-in to an everyday app is one item, holds what reads it, and a new one releases it", async (t) => {
  const w = await setup(t);
  w.add("brief", "Morning brief");
  w.add("follow", "Follow-ups");
  w.world.apps = [{ id: "c1", app: "gmail", state: "active" }];
  await w.readGmail("brief");
  await w.readGmail("follow");
  await w.later(MINUTE);
  assert.equal(w.world.appsAsked, 1);
  assert.equal(w.told.length, 0);

  w.world.apps = [{ id: "c1", app: "gmail", state: "ended" }];
  await w.later(60 * MINUTE);
  const [open, ...more] = await w.desk.list("owner");
  assert.deepEqual(more, []);
  assert.deepEqual(
    [open?.kind, open?.cause, open?.app, open?.routines.length],
    ["app", "signIn", { slug: "gmail", accountId: "c1" }, 2],
  );
  assert.deepEqual(w.switched.toSorted(), ["brief off", "follow off"]);
  assert.equal(w.told.length, 1);

  // With no account left that works, nothing is asked until somebody signs in.
  await w.later(3 * 60 * MINUTE);
  assert.equal(w.world.appsAsked, 2);
  const signIn = {
    botId: BOT,
    app: "gmail",
    operationId: "op",
    accountId: "c1",
    again: "c1",
    userId: "owner",
  };
  w.desk.appSignInBegan(signIn);
  await w.desk.appSignInStands(signIn, { state: "connected" });
  assert.deepEqual(await w.desk.list("owner"), []);
  assert.equal(w.switched.filter((line) => line.endsWith(" on")).length, 2);
  assert.equal(w.told.length, 1);
});

test("an account is a person's own only by a sign-in this server watched them end", async (t) => {
  const w = await setup(t);
  await w.db.insert(user).values({ id: "other", name: "Other", email: "other@example.test" });
  const whose = async (id: string) =>
    (await w.db.select().from(hostedAccount)).find((row) => row.id === id)?.signedInBy ?? null;
  const signIn = (operationId: string, accountId: string, userId: string) => ({
    botId: BOT,
    app: "gmail",
    operationId,
    accountId,
    again: null,
    userId,
  });
  const connected = { state: "connected" } as const;
  w.world.apps = ["c1", "c2", "c3"].map((id) => ({ id, app: "gmail", state: "active" }));

  const mine = signIn("op1", "c1", "owner");
  w.desk.appSignInBegan(mine);
  await w.desk.appSignInStands(mine, connected);
  // The page asks once more after the end was seen.
  await w.desk.appSignInStands(mine, connected);
  assert.equal(await whose("c1"), "owner");

  // A sign-in nobody began names somebody else's account.
  await w.desk.appSignInStands(signIn("made-up", "c1", "other"), connected);
  assert.notEqual(await whose("c1"), "other");

  // Two people hold the same open sign-in, so nobody knows who ended it.
  w.desk.appSignInBegan(signIn("op2", "c2", "owner"));
  w.desk.appSignInBegan(signIn("op2", "c2", "other"));
  await w.desk.appSignInStands(signIn("op2", "c2", "other"), connected);
  assert.equal(await whose("c2"), null);

  // An answer about another app ends no watch, so the second person still does not count as alone.
  w.desk.appSignInBegan(signIn("op3", "c3", "owner"));
  await w.desk.appSignInStands(
    { ...signIn("op3", "c3", "other"), app: "slack" },
    { state: "cancelled" },
  );
  w.desk.appSignInBegan(signIn("op3", "c3", "other"));
  await w.desk.appSignInStands(signIn("op3", "c3", "other"), connected);
  assert.equal(await whose("c3"), null);
});

test("the apps' service is asked once for several due routines, and never without an account", async (t) => {
  const w = await setup(t);
  const ids = ["a", "b", "c"];
  for (const id of ids) w.add(id, id);
  await w.later(MINUTE);
  await w.later(2 * 60 * MINUTE);
  assert.equal(w.world.appsAsked, 0);

  w.world.apps = [{ id: "c1", app: "gmail", state: "active" }];
  await w.desk.appsRead(BOT, {
    apps: [],
    accounts: [{ id: "c1", app: "gmail", state: "active", label: "", name: null, connectedAt: "" }],
  });
  for (const id of ids) await w.readGmail(id);
  await w.later(MINUTE);
  assert.equal(w.world.appsAsked, 0);
  for (const id of ids) {
    const job = w.jobs.get(id) ?? assert.fail(id);
    job.routine.nextRunAt = w.now() + 20 * MINUTE;
  }
  await w.later(16 * MINUTE);
  await w.later(MINUTE);
  assert.equal(w.world.appsAsked, 1);
});

test("a sign-in that the server forgot in a restart still releases what waited", async (t) => {
  const w = await setup(t);
  w.add("brief", "Morning brief");
  w.world.apps = [{ id: "c1", app: "gmail", state: "active" }];
  await w.readGmail("brief");
  await w.later(MINUTE);
  w.world.apps = [{ id: "c1", app: "gmail", state: "ended" }];
  await w.later(60 * MINUTE);
  assert.deepEqual(w.switched, ["brief off"]);

  // Nobody began it at this desk, and the service gave the account a new id.
  w.world.apps = [{ id: "c2", app: "gmail", state: "active" }];
  const signIn = { botId: BOT, app: "gmail", operationId: "op", accountId: "c2", again: null };
  await w.desk.appSignInStands({ ...signIn, userId: "owner" }, { state: "failed" });
  assert.equal((await w.desk.list("owner")).length, 1);
  await w.desk.appSignInStands({ ...signIn, userId: "owner" }, { state: "connected" });
  assert.deepEqual(await w.desk.list("owner"), []);
  assert.deepEqual(w.switched, ["brief off", "brief on"]);
});

test("one account that ended beside one that works holds nothing and explains no other failure", async (t) => {
  const w = await setup(t);
  w.add("brief", "Morning brief");
  w.world.apps = [
    { id: "c1", app: "gmail", state: "active" },
    { id: "c2", app: "gmail", state: "active" },
  ];
  await w.readGmail("brief");
  await w.later(MINUTE);
  w.world.apps = [
    { id: "c1", app: "gmail", state: "ended" },
    { id: "c2", app: "gmail", state: "active" },
  ];
  await w.later(60 * MINUTE);
  assert.equal((await w.desk.list("owner")).length, 1);
  assert.deepEqual(w.switched, []);
  w.ran("brief", "No such file");
  const { routine } = w.jobs.get("brief") ?? assert.fail("brief");
  assert.equal(await w.desk.explains(routine), false);
});

test("a routine an app starts waits for the answer about its account before it is paused", async (t) => {
  const w = await setup(t);
  w.add("mail", "File invoices");
  const { routine } = w.jobs.get("mail") ?? assert.fail("mail");
  routine.startsWhen = {
    kind: "item",
    app: "gmail",
    tool: "LIST",
    args: {},
    about: [],
    perHour: 6,
  };
  w.world.apps = [{ id: "c1", app: "gmail", state: "active" }];
  await w.readGmail("mail");
  await w.later(MINUTE);
  w.world.apps = [{ id: "c1", app: "gmail", state: "ended" }];
  w.wait(5 * MINUTE);
  routine.startTrouble = { cause: "signIn", times: 3, at: w.now() };
  await w.later(MINUTE);
  assert.deepEqual([w.switched, w.told], [[], []]);
  await w.later(10 * MINUTE);
  assert.deepEqual(w.switched, ["mail off"]);
  assert.deepEqual(
    w.told.map((fact) => fact.kind),
    ["repair"],
  );
});

test("a service that does not answer, or lists nothing, is no lost sign-in", async (t) => {
  const w = await setup(t);
  w.add("brief", "Morning brief");
  w.world.apps = [{ id: "c1", app: "gmail", state: "active" }];
  await w.readGmail("brief");
  await w.later(MINUTE);
  w.world.appsAnswer = false;
  await w.later(60 * MINUTE);
  w.world.appsAnswer = true;
  w.world.apps = [];
  await w.later(60 * MINUTE);
  assert.equal(w.world.appsAsked, 3);
  assert.deepEqual([w.told, w.switched, await w.desk.list("owner")], [[], [], []]);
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

/** A report every morning, which runs at its time unless that one is left out. */
async function daily(t: TestContext) {
  const w = await setup(t);
  w.world.usedTools = false;
  w.add("r1", "Morning news");
  await w.later(MINUTE);
  const job = w.jobs.get("r1") ?? assert.fail();
  /** The next morning, up to just before the one after it. */
  const morning = async () => {
    w.wait(2 * MINUTE);
    const next = w.now() + DAY;
    const ran = job.on;
    if (ran) w.ran("r1");
    await w.later(2 * MINUTE);
    job.routine.nextRunAt = next;
    await w.later(DAY - 4 * MINUTE);
    return ran;
  };
  const held = async () => (await routineWaits(w.db)).get(`${BOT}\nr1`);
  return { ...w, job, morning, held };
}

test("a report nobody reads comes less often, pauses after a week, and one reading brings it back", async (t) => {
  const w = await daily(t);
  const ran: boolean[] = [];
  for (let day = 1; day <= 8; day += 1) ran.push(await w.morning());
  assert.deepEqual(ran, [true, true, true, false, true, false, true, false]);
  const hold = await w.held();
  assert.deepEqual([hold?.cause, hold?.until], ["unread", null]);
  // It waits for a reader, so there is no single run to leave out or keep.
  assert.equal(await w.desk.skip(BOT, "r1", false), false);

  await noteOpening(w.db, BOT, { routineId: "r1", runId: "any" }, w.now());
  await w.later(MINUTE);
  assert.equal(await w.held(), undefined);
  assert.deepEqual([w.job.on, w.started, w.told], [true, ["r1"], []]);
});

test("a report that is read, marked as needed or does more than report keeps its times", async (t) => {
  const read = await daily(t);
  const needed = await daily(t);
  await setWorth(needed.db, { botId: BOT, routineId: "r1", needed: true });
  const works = await daily(t);
  works.world.usedTools = true;
  for (let day = 1; day <= 6; day += 1) {
    await noteOpening(read.db, BOT, null, read.now() + 60 * MINUTE);
    const at = works.now() + 2 * MINUTE;
    await works.db.insert(botAction).values({
      id: `a${day}`,
      botId: BOT,
      tool: "mcp__crm__update_contact",
      outcome: "ok",
      summary: "",
      durationMs: 1,
      session: `r1-${at}`,
      at: new Date(at),
    });
    const ran = [await read.morning(), await needed.morning(), await works.morning()];
    assert.deepEqual(ran, [true, true, true]);
  }
  assert.deepEqual([read.started, needed.started, works.started], [[], [], []]);
});

test("a card parked for a deleted Bot waits for its return, and nothing fails meanwhile", async (t) => {
  const w = await setup(t);
  w.world.cards = ["card"];
  w.world.waiting.set(BOT, null);
  await w.later(MINUTE);
  w.world.cards = [];
  w.world.waiting.clear();
  w.world.gone = true;
  await w.later(MINUTE);
  assert.deepEqual(w.released, []);
  w.world.gone = false;
  await w.later(MINUTE);
  assert.deepEqual(w.released, ["card"]);
});

test("a person who turns a slowed report on again ends its wait", async (t) => {
  const w = await daily(t);
  for (let day = 1; day <= 3; day += 1) await w.morning();
  assert.equal((await w.held())?.cause, "unread");
  assert.equal((await w.desk.personActs(BOT, "r1", "on")).held, true);
  assert.equal(await w.held(), undefined);
});

test("the standard brief waits only while nobody uses the workspace", async (t) => {
  const w = await daily(t);
  w.job.routine.review = "morning_brief";
  await noteOpening(w.db, BOT, null, w.now());
  await w.later(13 * DAY);
  assert.equal(await w.held(), undefined);
  w.job.routine.nextRunAt = w.now() + DAY + 60 * MINUTE;
  await w.later(DAY);
  const hold = await w.held();
  assert.deepEqual([hold?.cause, hold?.until], ["unread", null]);
  await w.later(DAY);
  await noteOpening(w.db, BOT, null, w.now());
  await w.later(MINUTE);
  assert.equal(await w.held(), undefined);
  assert.deepEqual(w.started, ["r1"]);
});

test("only a call whose name says so counts as reading", () => {
  const reads = (tool: string, summary = "") => onlyReads({ tool, summary });
  assert.ok(reads("web_search"));
  assert.ok(reads("mcp__gmail__listMessages"));
  assert.ok(reads("run_novogent_action", "action: goals.list; input: {}"));
  assert.equal(reads("mcp__crm__get_or_create_contact"), false);
  assert.equal(reads("mcp__sheets__find_replace"), false);
  assert.equal(reads("run_novogent_action", "action: goals.measure; input: {}"), false);
  assert.equal(reads("terminal"), false);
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
  assert.equal(w.told.length, 0);
});
