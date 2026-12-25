import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { auditEntry } from "@novogent/db/schema/company";
import { workHour } from "@novogent/db/schema/limits";
import { workHold } from "@novogent/db/schema/waiting";
import { createTestDatabase } from "@novogent/db/testing";

import { WorkLimitDesk, writeLimitIn, limitValues, type LimitSources } from "./work-limits";

const HOUR = 60 * 60_000;
const OWNER = { kind: "person", id: "owner" } as const;
const STARTS = { of: "starts", botId: null, team: null } as const;

async function setup(t: TestContext) {
  const { db, close } = createTestDatabase();
  t.after(close);
  await db
    .insert(user)
    .values({ id: "owner", name: "Owner", email: "owner@example.test", superadmin: true });
  let now = Date.UTC(2026, 0, 5, 9);
  const told: Parameters<LimitSources["tell"]>[1][] = [];
  const desk = new WorkLimitDesk({
    db,
    bots: async () => ["ada", "bora"],
    refresh: async () => undefined,
    unread: () => [],
    tell: (_eventId, fact) => void told.push(fact),
    botName: async () => "Ada",
    now: () => now,
  });
  const run = (turn: string, workId = "price") =>
    desk.admit("ada", { turn, kind: "routine", workId });
  return { db, desk, told, run, now: () => now, later: (ms: number) => void (now += ms) };
}

test("three starts run and the next two wait with one note, until a person allows more or a day passes", async (t) => {
  const w = await setup(t);
  await w.desk.set(OWNER, STARTS, { amount: 3, period: "day" });
  const answers: (string | null)[] = [];
  for (let i = 1; i <= 5; i += 1) {
    answers.push(await w.run(`run-${i}`));
    w.later(60_000);
  }
  assert.deepEqual(
    answers.map((answer) => answer === null),
    [true, true, true, false, false],
  );
  assert.equal(await w.run("run-3"), null, "a run that started goes on");
  assert.deepEqual(
    w.told.map((fact) => fact.limit),
    [{ of: "starts", used: 3, allowed: 3 }],
  );
  assert.deepEqual([...(await w.desk.waiting()).bots.keys()], ["ada", "bora"]);
  assert.equal((await w.desk.refusedSince(0)).size, 1);

  assert.equal(await w.desk.allowMore(OWNER, STARTS), true);
  assert.equal(await w.run("run-6"), null);
  w.later(25 * HOUR);
  assert.equal((await w.desk.waiting()).bots.size, 0);
});

test("a routine a person runs by hand is not refused", async (t) => {
  const w = await setup(t);
  await w.desk.set(OWNER, STARTS, { amount: 1, period: "day" });
  await w.run("run-1");
  await w.db.insert(workHold).values({
    botId: "ada",
    kind: "routine",
    workId: "price",
    cause: "allowance",
    state: "passed",
  });
  assert.equal(await w.run("run-2"), null);
  assert.notEqual(await w.run("run-3", "news"), null);
});

test("a Bot past its use in a day waits alone, and undoing the limit lets it go on", async (t) => {
  const w = await setup(t);
  await w.db.insert(workHour).values({
    botId: "ada",
    hour: new Date(w.now()),
    kind: "routine",
    workId: "price",
    tokens: 900,
  });
  await w.desk.set(OWNER, { of: "use", botId: "ada", team: null }, { amount: 800, period: "day" });
  assert.deepEqual([...(await w.desk.waiting()).bots.keys()], ["ada"]);
  assert.notEqual(await w.run("run-1"), null);
  const [entry] = await w.db.select().from(auditEntry);
  assert.ok(entry);
  await w.db.transaction((tx) =>
    writeLimitIn(tx, OWNER, entry.subjectId, limitValues(entry.before), { undoes: entry.id }),
  );
  await w.desk.applyNow();
  assert.equal((await w.desk.waiting()).bots.size, 0);
  assert.equal(await w.run("run-1"), null);
});
