import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { testConversation, testGrant, testPerson } from "../access/access.fixtures";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { withdrawing } from "./withdrawn";

test("a server's first pass stops what a removed person left, and nobody else's chat", async (t) => {
  const store = createTestDatabase();
  const hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  t.after(async () => {
    await hub.close();
    store.close();
  });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  const stopped: (string | null)[] = [];
  Object.assign(hub.bot("ada"), {
    subscribe: () => () => undefined,
    open: async () => ({ sessionId: "s1", pending: { queued: [], started: [], lost: [] } }),
    openAsks: () => [],
    readControl: async () => ({ goal: null, loop: null }),
    control: async () => undefined,
    interrupt: async (topic: string | null) => stopped.push(topic),
    runningProcesses: async () => [],
  });
  await testPerson(store.db, "gone", { on: [ada] });
  await testPerson(store.db, "stays", { on: [ada] });
  await testConversation(store.db, "gone", ada, "topic-gone", false);
  await testConversation(store.db, "stays", ada, "topic-stays", false);
  await testGrant(store.db, "gone", ada);

  const pass = withdrawing({ db: store.db, hermes: async () => hub });
  await pass();
  assert.deepEqual(stopped, ["topic-gone"]);
  await pass();
  assert.deepEqual(stopped, ["topic-gone"], "what was withdrawn once is not asked for again");
});
