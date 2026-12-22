import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { listAudit, undoChange } from "../company/audit";
import { currentSpend } from "../company/meter";
import { monthOf } from "../company/spend";
import {
  appUsageOver,
  askedToday,
  ASK_CALLS,
  countAsk,
  DEFAULT_ASK_LIMITS,
  readAskLimits,
  settleAsk,
  writeAskLimitsIn,
} from "./ask-limits";

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

const asking = (userId: string) => ({ app: "notes", userId, bot: "b1" });
const used = (cost: number) => ({
  service: "openrouter",
  model: "m",
  inputTokens: 100,
  outputTokens: 10,
  cost,
});
const boss = { kind: "person", id: "boss" } as const;

test("a day's limit holds for one person first and then for the whole app, and starts again", async () => {
  const now = Date.now();
  const spend = async (userId: string, cost: number) => {
    assert.equal(await countAsk(store.db, asking(userId), now), null);
    await settleAsk(store.db, asking(userId), used(cost), now);
  };
  await spend("deniz", 0.5);
  assert.equal(await countAsk(store.db, asking("deniz"), now), "person");
  await store.db.transaction((tx) =>
    writeAskLimitsIn(tx, boss, "notes", { personCents: 100, appCents: 90 }),
  );
  await spend("mert", 0.4);
  assert.equal(await countAsk(store.db, asking("ece"), now), "app");
  assert.equal(await countAsk(store.db, asking("deniz"), now + 36 * 60 * 60_000), null);

  const today = await askedToday(store.db, "notes", "mert", now);
  assert.deepEqual([today.all.calls, today.person.calls, today.person.cost], [2, 1, 0.4]);
  const { metered, total } = await currentSpend(store.db, monthOf(now));
  assert.ok(Math.abs(metered.apps - 0.9) < 1e-9 && total === metered.apps);
});

test("a call that never answers still counts, and one without a price stops at the day's calls", async () => {
  const now = Date.now();
  for (let call = 0; call < ASK_CALLS.person; call += 1)
    assert.equal(await countAsk(store.db, asking("deniz"), now), null);
  assert.equal(await countAsk(store.db, asking("deniz"), now), "person");
  assert.deepEqual(await appUsageOver(store.db, 7, now), []);
});

test("a person's asks in every app count against one day's limit, and another person's do not", async () => {
  const now = Date.now();
  const ask = (app: string, userId = "deniz") =>
    countAsk(store.db, { ...asking(userId), app }, now);
  for (const app of ["one", "two", "three", "four"]) {
    assert.equal(await ask(app), null);
    await settleAsk(store.db, { ...asking("deniz"), app }, used(0.5), now);
  }
  assert.equal(await ask("five"), "everywhere");
  assert.equal(await ask("five", "mert"), null);
  // An owner who gave one app a higher limit for a person meant it to be used.
  await store.db.transaction((tx) =>
    writeAskLimitsIn(tx, boss, "five", { personCents: 300, appCents: 500 }),
  );
  assert.equal(await ask("five"), null);
});

test("an owner's limits are a change with its undo", async () => {
  await store.db.transaction((tx) =>
    writeAskLimitsIn(tx, boss, "notes", { personCents: 0, appCents: 0 }),
  );
  assert.equal(await countAsk(store.db, asking("deniz")), "person");
  const [change] = (await listAudit(store.db, { limit: 1 })).entries;
  assert.ok(change?.subject === "appAskLimits" && change.appCents === 0);
  await assert.rejects(
    undoChange(store.db, { kind: "bot", id: "b1" }, change.id),
    /own device/,
    "a Bot does not raise its own limit back",
  );
  await undoChange(store.db, boss, change.id);
  assert.deepEqual(await readAskLimits(store.db, "notes"), DEFAULT_ASK_LIMITS);
});
