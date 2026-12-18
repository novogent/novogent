import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";

import { listAudit } from "./audit";
import { budgetDesk } from "./budget";
import { applyPolicy, changePolicy, readPolicy, type Actor } from "./policy";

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

function hubRefusing(refused: string): HermesHub {
  const row = (name: string) => ({ name, display_name: null, description: "" });
  const hub = {
    listBots: async () => ["ada", "bora"].map(row),
    api: {
      request: async (_method: string, _path: string, options: { profile?: string }) => {
        if (options.profile === refused) throw new Error("Hermes refused the write.");
        return { ok: true };
      },
    },
  };
  return hub as unknown as HermesHub;
}

test("an applied policy change keeps how many Bots it reached, and the log lists only the kinds asked", async () => {
  const { policy } = await readPolicy(store.db);
  const change = await changePolicy(store.db, owner, {
    ...policy,
    fileSnapshots: !policy.fileSnapshots,
  });
  const applied = await applyPolicy(store.db, hubRefusing("bora"), change);
  assert.deepEqual(applied.failed, ["bora"]);
  await budgetDesk(store.db, async () => hubRefusing("bora")).setRule(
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
    ["budget", "policy"],
  );
});
