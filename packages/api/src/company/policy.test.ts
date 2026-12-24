import { publishCompany } from "./delivery";
import { BindingError } from "./bindings";
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";

import { listAudit } from "./audit";
import { budgetDesk } from "./budget";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { type Actor } from "@novogent/db/audit";
import { ApprovalsNeedAPerson, changePolicy, readPolicy } from "./policy";

// A policy change through the desk the policy router calls, applied to a Hermes that lists two
// Bots and refuses the settings write of one of them.

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db
    .insert(user)
    .values({ id: "u1", name: "Deniz", email: "deniz@example.test", superadmin: true });
});
afterEach(() => store.close());

const owner: Actor = { kind: "person", id: "u1" };

async function hubRefusing(refused: string) {
  const profiles = ["default", "bora"];
  const row = (name: string) => ({ name, display_name: null, description: "" });
  const hub = {
    listBots: async () => profiles.map(row),
    api: {
      request: async (_method: string, _path: string, options: { profile?: string }) => {
        if (options.profile === refused) throw new Error("Hermes refused the write.");
        return { ok: true };
      },
    },
  } as unknown as HermesHub;
  await bindTestProfiles(store.db, hub, profiles);
  return hub;
}

test("an unknown reviewer cannot alter policy or create an audit entry", async () => {
  const prior = await readPolicy(store.db);
  await assert.rejects(
    changePolicy(
      store.db,
      owner,
      {
        ...prior.policy,
        reviewBot: "b~" + "0".repeat(32),
      },
      null,
    ),
    (error: unknown) => error instanceof BindingError && error.reason === "unknown",
  );
  assert.deepEqual(await readPolicy(store.db), prior);
});

test("a Bot takes nothing off what a person decides, and may add to it", async () => {
  const bot: Actor = { kind: "bot", id: "ada" };
  const start = (await readPolicy(store.db)).policy;
  assert.equal(start.holdSends, false, "a company starts with its Bots sending on their own");
  const policy = { ...start, holdSends: true };
  const held = await changePolicy(store.db, owner, policy, null);
  const [topic, ...rest] = policy.closedList.filter(({ on }) => on);
  assert.ok(topic);
  const others = policy.closedList.filter(({ id }) => id !== topic.id);
  for (const looser of [
    { holdSends: false },
    { closedList: [{ ...topic, on: false }, ...others] },
    { spendLimitCents: policy.spendLimitCents + 1 },
    { levels: { act: "Everything, the closed list included.", record: null } },
    { levels: { act: null, record: "Everything, the closed list included." } },
  ])
    await assert.rejects(
      changePolicy(store.db, bot, { ...policy, ...looser }, held.updatedAt),
      ApprovalsNeedAPerson,
    );
  assert.ok(rest.length > 0);
  const own = { id: "own-lease1", text: "Anything about the lease", on: true };
  const stricter = await changePolicy(
    store.db,
    bot,
    { ...policy, spendLimitCents: 0, closedList: [own, ...policy.closedList.toReversed()] },
    held.updatedAt,
  );
  assert.deepEqual(stricter.fields, ["spendLimitCents", "closedList"]);
  const freed = await changePolicy(
    store.db,
    owner,
    { ...policy, holdSends: false },
    stricter.updatedAt,
  );
  assert.equal(freed.after.holdSends, false, "a person may");
});

test("an applied policy change keeps how many Bots it reached, and the log lists only the kinds asked", async () => {
  const { policy } = await readPolicy(store.db);
  const change = await changePolicy(
    store.db,
    owner,
    {
      ...policy,
      fileSnapshots: !policy.fileSnapshots,
    },
    null,
  );
  const hub = await hubRefusing("bora");
  const applied = await publishCompany({ db: store.db, hermes: async () => hub }, change);
  assert.deepEqual(applied.failed, [botIdOf(hub, "bora")]);
  await budgetDesk({ db: store.db, hermes: async () => hub }).setRule(
    owner,
    { botId: null, team: null },
    { limitCents: 5000, warnPercent: 80 },
  );

  const policies = await listAudit(store.db, { limit: 10, subjects: ["policy"] });
  assert.equal(policies.entries.length, 1);
  const [entry] = policies.entries;
  assert.equal(entry?.subject, "policy");
  if (entry?.subject !== "policy") return;
  assert.deepEqual(entry.reach, { reached: 1, of: 2 });
  const all = await listAudit(store.db, { limit: 10 });
  assert.deepEqual(
    all.entries.map((each) => each.subject),
    ["budget", "botAccess", "botAccess", "policy"],
  );
});
