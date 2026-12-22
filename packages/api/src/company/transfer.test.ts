import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { checkInvitation, createInvitation } from "@novogent/auth/invitations";
import { user } from "@novogent/db/schema/auth";
import { templateShare } from "@novogent/db/schema/templates";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";
import { eq } from "drizzle-orm";

import { settingsFileSchema, type SettingsMapping } from "../schemas/transfer";
import { listAudit, NotUndoable, undoChange } from "./audit";
import { budgetDesk } from "./budget";
import { goalDesk } from "./goals";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { organizationDesk, ReportingCycle } from "./organization";
import { LastOwner, OwnerNotFound, OwnerUnchanged, writeOwnerIn } from "./owner";
import { type Actor } from "@novogent/db/audit";
import { changePolicy, readPolicy } from "./policy";
import {
  exportSettings,
  importSettings,
  SettingsNeedHermes,
  SettingsNeedMapping,
} from "./transfer";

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

async function hubWith(store: TestDatabase, names: string[]) {
  const row = (name: string) => ({ name, display_name: null, description: "" });
  const hub = {
    listBots: async () => names.map(row),
    bot: (profile: string) => ({ profile, call: async () => ({ profiles: [row(profile)] }) }),
  } as unknown as HermesHub;
  await bindTestProfiles(store.db, hub, names);
  return async () => hub;
}

test("the owner maps every Bot across companies, even when the names match", async () => {
  const source = await hubWith(from, ["default", "ada", "bora", "basil"]);
  const hub = await source();
  const adaId = botIdOf(hub, "ada");
  const boraId = botIdOf(hub, "bora");
  const basilId = botIdOf(hub, "basil");
  const adaKey = `bot:${adaId}`;
  const boraKey = `bot:${boraId}`;
  const { policy } = await readPolicy(from.db);
  await changePolicy(
    from.db,
    owner,
    {
      ...policy,
      holdSends: true,
      reviewBot: basilId,
    },
    null,
  );
  const goals = goalDesk({ db: from.db, hermes: source });
  const orders = await goals.saveGoal(owner, {
    title: "Orders",
    target: 100,
    unit: "orders",
    sourceFile: null,
  });
  await goals.saveProject(owner, { goalId: orders, title: "Shop" });
  const chart = organizationDesk({ db: from.db, hermes: source });
  await chart.set(owner, { key: adaKey, reportsTo: boraKey, keeps: "The price list" });
  await chart.set(owner, { key: `bot:${basilId}`, reportsTo: null, keeps: "The ledger" });
  await chart.set(owner, { key: "person:u2", reportsTo: adaKey });
  const budgets = budgetDesk({ db: from.db, hermes: source });
  await budgets.setRule(owner, { botId: null, team: null }, { limitCents: 5000, warnPercent: 80 });
  await budgets.setRule(
    owner,
    { botId: basilId, team: null },
    { limitCents: 900, warnPercent: 50 },
  );
  await budgets.setRule(
    owner,
    { botId: null, team: boraKey },
    { limitCents: 2000, warnPercent: 80 },
  );
  await budgets.setRule(
    owner,
    { botId: null, team: "person:u1" },
    { limitCents: 3000, warnPercent: 80 },
  );

  const file = settingsFileSchema.parse(JSON.parse(JSON.stringify(await exportSettings(from.db))));
  assert.deepEqual(file.labels, { [adaId]: "ada", [boraId]: "bora", [basilId]: "basil" });
  assert.equal(
    settingsFileSchema.safeParse({ ...file, labels: { [adaId]: "https://example.test" } }).success,
    false,
  );
  assert.deepEqual(
    file.bots.map((bot) => bot.id),
    [adaId, basilId].sort(),
    "a person's line stays behind",
  );
  assert.deepEqual(
    file.budgets.map((rule) => [rule.botId, rule.team]),
    [
      [basilId, null],
      [null, null],
      [null, boraId],
    ],
    "a team a person leads stays behind",
  );

  const target = await hubWith(to, ["default", "ada", "bora", "basil"]);
  const destination = { db: to.db, hermes: target };
  const next = await target();
  const employee = botIdOf(next, "bora");
  const lead = botIdOf(next, "ada");
  const reviewer = botIdOf(next, "basil");
  assert.notEqual(lead, adaId);
  const mapping = [
    { source: adaId, target: employee },
    { source: boraId, target: lead },
    { source: basilId, target: reviewer },
  ];
  const before = await exportSettings(to.db, 0);
  await assert.rejects(
    importSettings(destination, owner, file, () => undefined),
    (error) => {
      assert.ok(error instanceof SettingsNeedMapping);
      assert.deepEqual(
        error.choices.sources.map(({ id }) => id).sort(),
        [adaId, boraId, basilId].sort(),
      );
      return true;
    },
  );
  assert.deepEqual(await exportSettings(to.db, 0), before);
  assert.equal((await listAudit(to.db, { limit: 20 })).entries.length, 0);
  const first = await importSettings(destination, owner, file, () => undefined, mapping);
  assert.deepEqual(first, {
    policy: true,
    goals: 1,
    projects: 1,
    bots: 2,
    budgets: 3,
  });
  assert.deepEqual(
    (await budgetDesk({ db: to.db, hermes: target }).state()).rules.map((rule) => [
      rule.botId,
      rule.team,
      rule.limitCents,
    ]),
    [
      [reviewer, null, 900],
      [null, null, 5000],
      [null, `bot:${lead}`, 2000],
    ],
  );
  const imported = (await readPolicy(to.db)).policy;
  assert.equal(imported.holdSends, true);
  assert.equal(imported.reviewBot, reviewer);
  const ada = (await organizationDesk({ db: to.db, hermes: target }).chart(true)).members.find(
    (member) => member.key === `bot:${employee}`,
  );
  assert.deepEqual([ada?.reportsTo, ada?.keeps], [`bot:${lead}`, "The price list"]);
  const { entries } = await listAudit(to.db, { limit: 20 });
  assert.ok(entries.length >= 5 && entries.every((entry) => entry.actor.id === "u1"));

  const local = await exportSettings(to.db);
  const again = await importSettings(destination, owner, local, () => undefined);
  assert.deepEqual([again.policy, again.goals, again.projects], [false, 0, 0]);
});

test("each reference needs a distinct live destination before any setting can change", async () => {
  const foreign = await (await hubWith(from, ["default", "lead", "spender", "team"]))();
  const review = botIdOf(foreign, "default");
  const lead = botIdOf(foreign, "lead");
  const spender = botIdOf(foreign, "spender");
  const team = botIdOf(foreign, "team");
  const names = ["default", "lead", "spender", "team", "worker"];
  const old = await (await hubWith(to, [...names, "retired"]))();
  const retired = botIdOf(old, "retired");
  const hermes = await hubWith(to, names);
  const local = await hermes();
  const worker = botIdOf(local, "worker");
  const target = (name: string) => botIdOf(local, name);
  const before = await exportSettings(to.db, 0);
  const file = settingsFileSchema.parse({
    ...before,
    policy: { ...before.policy, reviewBot: review, holdSends: true },
    goals: [{ title: "Orders", target: 10, unit: "boxes", sourceFile: null, projects: [] }],
    bots: [{ id: worker, reportsTo: lead, keeps: "Orders" }],
    budgets: [
      { botId: spender, team: null, limitCents: 500, warnPercent: 80 },
      { botId: null, team, limitCents: 600, warnPercent: 80 },
    ],
  });
  const choices = [
    { source: lead, target: target("lead") },
    { source: spender, target: target("spender") },
    { source: team, target: target("team") },
  ];
  const submit = (mapping: SettingsMapping) =>
    importSettings({ db: to.db, hermes }, owner, file, () => undefined, mapping);
  const complete = [...choices, { source: review, target: target("default") }];
  for (const invalid of [
    ...complete.map((_, index) => complete.filter((_, position) => position !== index)),
    ...[worker, target("team"), retired, review].map((id) => [
      ...choices,
      { source: review, target: id },
    ]),
    [...choices, { source: lead, target: target("default") }],
    [...choices, { source: worker, target: target("default") }],
  ]) {
    await assert.rejects(submit(invalid), SettingsNeedMapping);
  }
  await assert.rejects(
    importSettings(
      {
        db: to.db,
        hermes: async () => {
          throw new Error("offline");
        },
      },
      owner,
      file,
      () => undefined,
      complete,
    ),
    SettingsNeedHermes,
  );
  const cyclic = { ...file, bots: [...file.bots, { id: lead, reportsTo: worker, keeps: null }] };
  await assert.rejects(
    importSettings({ db: to.db, hermes }, owner, cyclic, () => undefined, complete),
    ReportingCycle,
  );
  assert.deepEqual(await exportSettings(to.db, 0), before);
  assert.equal((await listAudit(to.db, { limit: 20 })).entries.length, 0);
  await submit(complete);
  const after = await exportSettings(to.db, 0);
  assert.equal(after.policy.reviewBot, target("default"));
  assert.deepEqual(after.bots, [{ id: worker, reportsTo: target("lead"), keeps: "Orders" }]);
  assert.deepEqual(
    after.budgets.map(({ botId, team }) => [botId, team]),
    [
      [target("spender"), null],
      [null, target("team")],
    ],
  );
});

test("the links an owner gave out end when they become a member, and only theirs", async () => {
  await to.db.transaction((tx) => writeOwnerIn(tx, owner, "u2", true));
  const invited = await Promise.all(
    ["u1", "u2"].map((createdBy) => createInvitation(to.db, { createdBy })),
  );
  await to.db.insert(templateShare).values(
    ["u1", "u2"].map((sharedBy) => ({
      id: sharedBy,
      tokenHash: sharedBy,
      botId: "b~" + "1".repeat(32),
      files: [],
      parts: { instructions: true, skills: [], routines: [] },
      sharedBy,
    })),
  );
  const open = async () => {
    const checks = await Promise.all(invited.map(({ token }) => checkInvitation(to.db, token)));
    const shares = await to.db.select().from(templateShare).orderBy(templateShare.id);
    return [...checks.map(({ ok }) => ok), ...shares.map(({ stoppedAt }) => stoppedAt === null)];
  };
  assert.deepEqual(await open(), [true, true, true, true]);
  await to.db.transaction((tx) => writeOwnerIn(tx, owner, "u2", false));
  assert.deepEqual(await open(), [true, false, true, false]);
  await to.db.transaction((tx) => writeOwnerIn(tx, owner, "u2", true));
  assert.deepEqual(await open(), [true, false, true, false], "being an owner again opens none");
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
