import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { freshBots } from "../bot-record";
import { botIdOf } from "../company/identity";
import { call } from "@orpc/server";
import { enrollmentFixture } from "../company/enrollment.fixtures";
import { readCompanyFacts } from "../company/setup";
import { appRouter } from "./index";
import { bindTestProfiles } from "../company/identity.fixtures";
import { setupBots } from "./setup";

// Rows shaped like the development Hermes's answers: `profiles.list` and the per-profile totals of
// /api/profiles/sessions (Hermes 0.23.4).

test("the main Bot leads, then the Bots people talked with most", async (t) => {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["cem", "bora", "default", "ada"]);
  const bots = setupBots([
    { bots: await freshBots(hub), counts: { byBot: { default: 0, ada: 2, bora: 5, cem: 2 } } },
  ]);
  assert.deepEqual(bots, [
    { id: botIdOf(hub, "default"), chats: 0 },
    { id: botIdOf(hub, "bora"), chats: 5 },
    { id: botIdOf(hub, "ada"), chats: 2 },
    { id: botIdOf(hub, "cem"), chats: 2 },
  ]);
});

test("welcome keeps namesakes separate and does not restart setup on a partition", async (t) => {
  const { db, owner, installations, connect, second } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  const id = await installations.attachRemote(connect());
  for (const [hub, total] of [
    [primary, 1],
    [second, 7],
  ] as const) {
    Object.assign(hub.api, {
      request: async () => ({ total, profile_totals: { default: total } }),
    });
  }
  Object.assign(primary.bot("default"), { call: async () => ({ ok: true }) });
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  const state = () => call(appRouter.setup.state, undefined, { context });
  const online = await state();
  assert.equal(online.main.id, botIdOf(primary, "default"));
  assert.equal(online.chats, 8);
  assert.deepEqual(
    online.bots.map((bot) => bot.chats),
    [1, 7],
  );
  assert.equal(online.bots[0]?.id, online.main.id);
  assert.notEqual(online.bots[1]?.id, online.main.id);
  await installations.disconnect(id);
  Object.assign(primary.api, { request: async () => ({ total: 0 }) });
  const offline = await state();
  assert.equal(offline.chats, null);
  assert.deepEqual(
    offline.bots.map((bot) => bot.id),
    online.bots.map((bot) => bot.id),
  );
  assert.equal((await readCompanyFacts(db, primary))?.bots, 2);
});

test("the owner's first read already has the Bots it finds in Hermes", async (t) => {
  const { db, owner, installations } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  const known = await primary.discover();
  primary.discover = async () => ({
    ...known,
    profiles: ["default", "ada", "bora"].map((name, at) => ({
      ...(known.profiles[at] ?? { previousNames: [], proof: `1:2:10${at}` }),
      profile: { name, is_default: name === "default" },
    })),
  });
  Object.assign(primary.api, { request: async () => ({ total: 0 }) });
  Object.assign(primary.bot("default"), { call: async () => ({ ok: true }) });
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  const state = await call(appRouter.setup.state, undefined, { context });
  assert.equal(state.chats, 0);
  assert.equal(state.bots.length, 3);
});

test("a Bot Hermes could not count has no conversations", async (t) => {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  assert.deepEqual(setupBots([{ bots: await freshBots(hub), counts: null }]), [
    { id: botIdOf(hub, "default"), chats: 0 },
    { id: botIdOf(hub, "ada"), chats: 0 },
  ]);
});
