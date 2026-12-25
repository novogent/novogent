import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { budgetRule } from "@novogent/db/schema/budget";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";

import { listAudit, NotUndoable } from "./audit";
import { readAutonomy, setAutonomy } from "./autonomy";
import { writeRuleIn } from "./budget";
import { handOver, NothingToHandOver, undoHandOver } from "./handover";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import {
  reportingLines,
  ReportingCycle,
  standingLines,
  teamLeads,
  teamsOf,
  teamsUnder,
  writeMemberIn,
} from "./organization";
import type { Actor } from "@novogent/db/audit";

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db
    .insert(user)
    .values({ id: "u1", name: "Deniz", email: "deniz@example.test", superadmin: true });
});
afterEach(() => store.close());

const owner: Actor = { kind: "person", id: "u1" };

/** A Hermes that lists these Bots, each with its own row, as the organization desk reads them. */
async function hubWith(names: string[]) {
  const hub = {
    listBots: async () => ["default", ...names].map((name) => ({ name, display_name: null })),
    bot: (profile: string) => ({
      profile,
      call: async () => ({ profiles: [{ name: profile, display_name: null }] }),
    }),
  } as unknown as HermesHub;
  await bindTestProfiles(store.db, hub, ["default", ...names]);
  return { hermes: async () => hub, key: (name: string) => `bot:${botIdOf(hub, name)}` };
}

const line = (key: string, reportsTo: string | null) =>
  store.db.transaction((tx) =>
    writeMemberIn(tx, owner, key, { title: null, reportsTo, keeps: null }),
  );

test("a team is its lead and every Bot under it; a Bot reads its teams nearest first and the teams under it", async () => {
  const { key } = await hubWith(["ada", "bora", "cem", "gone", "left"]);
  const lines = new Map<string, string | null>([
    [key("ada"), "person:u1"],
    [key("bora"), key("ada")],
    ["person:u2", key("ada")],
    [key("cem"), "person:u2"],
    [key("gone"), key("left")],
  ]);
  const standing = standingLines(
    lines,
    new Set(["person:u1", "person:u2"]),
    new Set([key("ada"), key("bora"), key("cem")]),
  );
  assert.equal(standing.get(key("gone")), null, "a line to a Bot that left reads as none");
  assert.deepEqual([...teamLeads(standing)].sort(), [key("ada"), "person:u1", "person:u2"]);
  assert.deepEqual(teamsOf(standing, key("cem")), ["person:u2", key("ada"), "person:u1"]);
  assert.deepEqual(teamsOf(standing, key("ada")), [key("ada"), "person:u1"]);
  assert.deepEqual(
    teamsOf(standing, key("bora")),
    [key("ada"), "person:u1"],
    "a Bot over nobody leads no team",
  );
  assert.deepEqual(teamsUnder(standing, "person:u1"), [key("ada"), "person:u2"]);
  assert.deepEqual(teamsUnder(standing, key("bora")), []);
});

test("a hand-over moves the reports and the budget, seats the new lead, and undoes as one change", async () => {
  const { hermes, key } = await hubWith(["ada", "bora", "cem", "dora"]);
  await line(key("ada"), "person:u1");
  await line(key("bora"), key("ada"));
  await line(key("cem"), key("ada"));
  await store.db.transaction((tx) =>
    writeRuleIn(
      tx,
      owner,
      { botId: null, team: key("ada") },
      { limitCents: 5000, warnPercent: 80 },
    ),
  );

  await setAutonomy(store.db, owner, { botId: null, team: key("ada") }, "guided");
  const levelOf = async (name: string) =>
    (await readAutonomy(store.db, { botId: null, team: key(name) })).own;

  const moved = await handOver({ db: store.db, hermes }, owner, {
    from: key("ada"),
    to: key("dora"),
  });

  assert.deepEqual([await levelOf("ada"), await levelOf("dora")], [null, "guided"]);
  assert.deepEqual(moved, { lines: 3, budget: "moved", facts: 0, factsLeft: 0, memory: "off" });
  const lines = await reportingLines(store.db);
  assert.equal(lines.get(key("dora")), "person:u1", "the new lead takes the old one's place");
  assert.equal(lines.get(key("bora")), key("dora"));
  assert.equal(lines.get(key("cem")), key("dora"));
  assert.equal(lines.get(key("ada")), "person:u1");
  const rules = await store.db.select().from(budgetRule);
  assert.deepEqual(
    rules.map((rule) => [rule.team, rule.limitCents]),
    [[key("dora"), 5000]],
  );
  const [entry, ...rest] = (await listAudit(store.db, { limit: 10 })).entries;
  assert.equal(entry?.subject, "handover");
  assert.ok(entry?.subject === "handover" && entry.members === 3 && entry.budget && entry.undoable);
  assert.equal(
    rest.filter((each) => each.subject === "member" && each.member === key("bora")).length,
    1,
    "the parts are not listed on their own; the earlier line is",
  );

  assert.deepEqual(await undoHandOver({ db: store.db, hermes }, owner, entry!.id), { left: 0 });
  const back = await reportingLines(store.db);
  assert.equal(back.get(key("bora")), key("ada"));
  assert.equal(back.get(key("dora")) ?? null, null);
  assert.deepEqual([await levelOf("ada"), await levelOf("dora")], ["guided", null]);
  const restored = await store.db.select().from(budgetRule);
  assert.deepEqual(
    restored.map((rule) => rule.team),
    [key("ada")],
  );
});

for (const change of ["reassign", "cycle"]) {
  test(`undo preserves a later change to the reporting tree (${change}) and restores the other lines`, async () => {
    const { hermes, key } = await hubWith(["ada", "bora", "cem", "dora"]);
    const context = { db: store.db, hermes };
    await line(key("bora"), key("ada"));
    await line(key("cem"), key("ada"));
    await handOver(context, owner, { from: key("ada"), to: key("dora") });
    const [entry] = (await listAudit(store.db, { limit: 10 })).entries;
    assert.ok(entry?.subject === "handover");
    if (change === "reassign") await line(key("bora"), "person:u1");
    else await line(key("ada"), key("bora"));

    assert.deepEqual(await undoHandOver(context, owner, entry.id), { left: 1 });
    const lines = await reportingLines(store.db);
    assert.equal(lines.get(key("bora")), change === "reassign" ? "person:u1" : key("dora"));
    assert.equal(lines.get(key("cem")), key("ada"));
    await assert.rejects(undoHandOver(context, owner, entry.id), NotUndoable);
  });
}

test("a lead above the team keeps its place, and a member with nothing to hand over is refused", async () => {
  const { hermes, key } = await hubWith(["ada", "bora"]);
  await line(key("ada"), "person:u1");
  await line(key("bora"), key("ada"));

  await assert.rejects(
    handOver({ db: store.db, hermes }, owner, { from: key("bora"), to: key("ada") }),
    NothingToHandOver,
  );
  await assert.rejects(
    handOver({ db: store.db, hermes }, owner, { from: key("ada"), to: key("ada") }),
    ReportingCycle,
  );
  const moved = await handOver({ db: store.db, hermes }, owner, {
    from: key("ada"),
    to: "person:u1",
  });
  assert.equal(moved.lines, 1);
  const lines = await reportingLines(store.db);
  assert.equal(lines.get(key("bora")), "person:u1");
  assert.equal(lines.get("person:u1") ?? null, null);
});
