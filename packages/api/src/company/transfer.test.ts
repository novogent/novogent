import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";
import { eq } from "drizzle-orm";

import { settingsFileSchema } from "../schemas/transfer";
import { listAudit, NotUndoable, undoChange } from "./audit";
import { budgetDesk } from "./budget";
import { goalDesk } from "./goals";
import { organizationDesk } from "./organization";
import { LastOwner, OwnerNotFound, OwnerUnchanged, writeOwnerIn } from "./owner";
import { changePolicy, readPolicy, type Actor } from "./policy";
import { exportSettings, importSettings } from "./transfer";

// Moving a company's settings between two installations, and handing one to another person,
// through the desks the transfer router calls. The Hermes here only lists Bots.

let from: TestDatabase;
let to: TestDatabase;
beforeEach(async () => {
  from = createTestDatabase();
  to = createTestDatabase();
  for (const store of [from, to])
    await store.db.insert(user).values([
      { id: "u1", name: "Deniz", email: "deniz@example.test", superadmin: true },
      { id: "u2", name: "Ece", email: "ece@example.test" },
    ]);
});
afterEach(() => {
  from.close();
  to.close();
});

const owner: Actor = { kind: "person", id: "u1" };

function hubWith(names: string[]): () => Promise<HermesHub> {
  const row = (name: string) => ({ name, display_name: null, description: "" });
  const hub = {
    listBots: async () => names.map(row),
    bot: (profile: string) => ({ profile, call: async () => ({ profiles: [row(profile)] }) }),
  };
  return async () => hub as unknown as HermesHub;
}

test("settings travel to another Novogent as the importer's changes, skipping a Bot it lacks", async () => {
  const source = hubWith(["ada", "bora", "basil"]);
  const { policy } = await readPolicy(from.db);
  await changePolicy(from.db, owner, {
    ...policy,
    holdSends: true,
    reviewBot: "basil",
  });
  const goals = goalDesk(from.db, source);
  const orders = await goals.saveGoal(owner, {
    title: "Orders",
    target: 100,
    unit: "orders",
    sourceFile: null,
  });
  await goals.saveProject(owner, { goalId: orders, title: "Shop" });
  const chart = organizationDesk(from.db, source);
  await chart.set(owner, { key: "bot:ada", reportsTo: "bot:bora", keeps: "The price list" });
  await chart.set(owner, { key: "bot:basil", reportsTo: null, keeps: "The ledger" });
  await chart.set(owner, { key: "person:u2", reportsTo: "bot:ada" });
  const budgets = budgetDesk(from.db, source);
  await budgets.setRule(owner, { botId: null, team: null }, { limitCents: 5000, warnPercent: 80 });
  await budgets.setRule(
    owner,
    { botId: "basil", team: null },
    { limitCents: 900, warnPercent: 50 },
  );
  await budgets.setRule(
    owner,
    { botId: null, team: "bot:bora" },
    { limitCents: 2000, warnPercent: 80 },
  );
  await budgets.setRule(
    owner,
    { botId: null, team: "person:u1" },
    { limitCents: 3000, warnPercent: 80 },
  );

  const file = settingsFileSchema.parse(JSON.parse(JSON.stringify(await exportSettings(from.db))));
  assert.deepEqual(
    file.bots.map((bot) => bot.id),
    ["ada", "basil"],
    "a person's line stays behind",
  );
  assert.deepEqual(
    file.budgets.map((rule) => [rule.botId, rule.team]),
    [
      ["basil", null],
      [null, null],
      [null, "bora"],
    ],
    "a team a person leads stays behind",
  );

  const target = hubWith(["ada", "bora"]);
  const first = await importSettings(to.db, target, owner, file, () => undefined);
  assert.deepEqual(first, {
    policy: true,
    goals: 1,
    projects: 1,
    bots: 1,
    budgets: 2,
    missingBots: ["basil"],
  });
  assert.deepEqual(
    (await budgetDesk(to.db, target).state()).rules.map((rule) => [rule.team, rule.limitCents]),
    [
      [null, 5000],
      ["bot:bora", 2000],
    ],
  );
  const imported = (await readPolicy(to.db)).policy;
  assert.equal(imported.holdSends, true);
  assert.equal(imported.reviewBot, null, "the review Bot is not here");
  const ada = (await organizationDesk(to.db, target).chart(true)).members.find(
    (member) => member.key === "bot:ada",
  );
  assert.deepEqual([ada?.reportsTo, ada?.keeps], ["bot:bora", "The price list"]);
  const { entries } = await listAudit(to.db, { limit: 20 });
  assert.ok(entries.length >= 5 && entries.every((entry) => entry.actor.id === "u1"));

  const again = await importSettings(to.db, target, owner, file, () => undefined);
  assert.deepEqual([again.policy, again.goals, again.projects], [false, 0, 0]);
});

test("an owner makes another person an owner, steps down, and the change log puts both back", async () => {
  const owners = async () =>
    (await to.db.select({ id: user.id }).from(user).where(eq(user.superadmin, true)))
      .map((row) => row.id)
      .sort();
  const set = (actor: Actor, userId: string, on: boolean) =>
    to.db.transaction((tx) => writeOwnerIn(tx, actor, userId, on));
  await assert.rejects(set(owner, "u1", false), LastOwner, "the only owner stays one");
  await set(owner, "u2", true);
  assert.deepEqual(await owners(), ["u1", "u2"]);
  await assert.rejects(set(owner, "u2", true), OwnerUnchanged);
  await assert.rejects(set(owner, "u9", true), OwnerNotFound);

  const [made] = (await listAudit(to.db, { limit: 1 })).entries;
  assert.ok(made?.subject === "owner");
  assert.deepEqual(
    [made.userId, made.person, made.before, made.after],
    ["u2", "Ece", { owner: false }, { owner: true }],
  );
  await set(owner, "u1", false);
  assert.deepEqual(await owners(), ["u2"]);
  await assert.rejects(
    undoChange(to.db, { kind: "person", id: "u2" }, made.id),
    NotUndoable,
    "undoing it would leave no owner",
  );
  const [stepped] = (await listAudit(to.db, { limit: 1 })).entries;
  assert.ok(stepped);
  await undoChange(to.db, { kind: "person", id: "u2" }, stepped.id);
  assert.deepEqual(await owners(), ["u1", "u2"]);
});
