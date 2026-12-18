import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { budgetRule } from "@novogent/db/schema/budget";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";

import { listAudit } from "./audit";
import { writeRuleIn } from "./budget";
import { handOver, NothingToHandOver, undoHandOver } from "./handover";
import {
  reportingLines,
  ReportingCycle,
  standingLines,
  teamLeads,
  teamsOf,
  teamsUnder,
  writeMemberIn,
} from "./organization";
import type { Actor } from "./policy";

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
function hubWith(names: string[]): () => Promise<HermesHub> {
  const hub = {
    listBots: async () => names.map((name) => ({ name, display_name: null })),
    bot: (profile: string) => ({
      profile,
      call: async () => ({ profiles: [{ name: profile, display_name: null }] }),
    }),
  };
  return async () => hub as unknown as HermesHub;
}

const line = (key: string, reportsTo: string | null) =>
  store.db.transaction((tx) =>
    writeMemberIn(tx, owner, key, { title: null, reportsTo, keeps: null }),
  );

test("a team is its lead and every Bot under it; a Bot reads its teams nearest first and the teams under it", () => {
  const lines = new Map<string, string | null>([
    ["bot:ada", "person:u1"],
    ["bot:bora", "bot:ada"],
    ["person:u2", "bot:ada"],
    ["bot:cem", "person:u2"],
    ["bot:gone", "bot:left"],
  ]);
  const standing = standingLines(
    lines,
    new Set(["person:u1", "person:u2"]),
    new Set(["bot:ada", "bot:bora", "bot:cem"]),
  );
  assert.equal(standing.get("bot:gone"), null, "a line to a Bot that left reads as none");
  assert.deepEqual([...teamLeads(standing)].sort(), ["bot:ada", "person:u1", "person:u2"]);
  assert.deepEqual(teamsOf(standing, "bot:cem"), ["person:u2", "bot:ada", "person:u1"]);
  assert.deepEqual(teamsOf(standing, "bot:ada"), ["bot:ada", "person:u1"]);
  assert.deepEqual(
    teamsOf(standing, "bot:bora"),
    ["bot:ada", "person:u1"],
    "a Bot over nobody leads no team",
  );
  assert.deepEqual(teamsUnder(standing, "person:u1"), ["bot:ada", "person:u2"]);
  assert.deepEqual(teamsUnder(standing, "bot:bora"), []);
});

test("a hand-over moves the reports and the budget, seats the new lead, and undoes as one change", async () => {
  const hermes = hubWith(["ada", "bora", "cem", "dora"]);
  await line("bot:ada", "person:u1");
  await line("bot:bora", "bot:ada");
  await line("bot:cem", "bot:ada");
  await store.db.transaction((tx) =>
    writeRuleIn(tx, owner, { botId: null, team: "bot:ada" }, { limitCents: 5000, warnPercent: 80 }),
  );

  const moved = await handOver({ db: store.db, hermes }, owner, {
    from: "bot:ada",
    to: "bot:dora",
  });

  assert.deepEqual(moved, { lines: 3, budget: "moved", facts: 0, factsLeft: 0, memory: "off" });
  const lines = await reportingLines(store.db);
  assert.equal(lines.get("bot:dora"), "person:u1", "the new lead takes the old one's place");
  assert.equal(lines.get("bot:bora"), "bot:dora");
  assert.equal(lines.get("bot:cem"), "bot:dora");
  assert.equal(lines.get("bot:ada"), "person:u1");
  const rules = await store.db.select().from(budgetRule);
  assert.deepEqual(
    rules.map((rule) => [rule.team, rule.limitCents]),
    [["bot:dora", 5000]],
  );
  const [entry, ...rest] = (await listAudit(store.db, { limit: 10 })).entries;
  assert.equal(entry?.subject, "handover");
  assert.ok(entry?.subject === "handover" && entry.members === 3 && entry.budget && entry.undoable);
  assert.equal(
    rest.filter((each) => each.subject === "member" && each.member === "bot:bora").length,
    1,
    "the parts are not listed on their own; the earlier line is",
  );

  assert.deepEqual(await undoHandOver({ db: store.db, hermes }, owner, entry!.id), { left: 0 });
  const back = await reportingLines(store.db);
  assert.equal(back.get("bot:bora"), "bot:ada");
  assert.equal(back.get("bot:dora") ?? null, null);
  const restored = await store.db.select().from(budgetRule);
  assert.deepEqual(
    restored.map((rule) => rule.team),
    ["bot:ada"],
  );
});

test("a lead above the team keeps its place, and a member with nothing to hand over is refused", async () => {
  const hermes = hubWith(["ada", "bora"]);
  await line("bot:ada", "person:u1");
  await line("bot:bora", "bot:ada");

  await assert.rejects(
    handOver({ db: store.db, hermes }, owner, { from: "bot:bora", to: "bot:ada" }),
    NothingToHandOver,
  );
  await assert.rejects(
    handOver({ db: store.db, hermes }, owner, { from: "bot:ada", to: "bot:ada" }),
    ReportingCycle,
  );
  const moved = await handOver({ db: store.db, hermes }, owner, {
    from: "bot:ada",
    to: "person:u1",
  });
  assert.equal(moved.lines, 1);
  const lines = await reportingLines(store.db);
  assert.equal(lines.get("bot:bora"), "person:u1");
  assert.equal(lines.get("person:u1") ?? null, null);
});
