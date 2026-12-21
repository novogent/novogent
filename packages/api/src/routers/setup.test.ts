import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { botIdOf, discoverBots } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { setupBots } from "./setup";

// Rows shaped like the development Hermes's answers: `profiles.list` and the per-profile totals of
// /api/profiles/sessions (Hermes 0.23.4).

test("the main Bot leads, then the Bots people talked with most", async (t) => {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["cem", "bora", "default", "ada"]);
  const bots = setupBots(await discoverBots(hub), { default: 0, ada: 2, bora: 5, cem: 2 });
  assert.deepEqual(bots, [
    { id: botIdOf(hub, "default"), chats: 0 },
    { id: botIdOf(hub, "bora"), chats: 5 },
    { id: botIdOf(hub, "ada"), chats: 2 },
    { id: botIdOf(hub, "cem"), chats: 2 },
  ]);
});

test("a Bot Hermes could not count has no conversations", async (t) => {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  assert.deepEqual(setupBots(await discoverBots(hub), {}), [
    { id: botIdOf(hub, "default"), chats: 0 },
    { id: botIdOf(hub, "ada"), chats: 0 },
  ]);
});
