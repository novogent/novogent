import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { goal } from "@novogent/db/schema/goals";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, type SubmitOptions } from "@novogent/hermes";
import { call } from "@orpc/server";

import { readMenu } from "../menu";
import { setupRouter } from "../routers/setup";
import { BindingError } from "./bindings";
import { bindTestProfiles } from "./identity.fixtures";
import { beginSetup, setupPrompt } from "./setup";

// The setup's start through its real reads: the database of a new installation and a stand-in hub
// that answers as the development Hermes (1.0.5) does for a company with only its main Bot.

const stores: { close(): void }[] = [];
after(() => stores.forEach((store) => store.close()));

const OWNER = { id: "person:u1", name: "Deniz" };

async function company(bots: string[] = ["default"]) {
  const sent: { profile: string; text: string; options: SubmitOptions }[] = [];
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  Object.assign(hub.api, {
    request: async () => ({
      total: 0,
      profile_totals: Object.fromEntries(bots.map((b) => [b, 0])),
    }),
  });
  for (const profile of bots)
    Object.assign(hub.bot(profile), {
      subscribe: () => () => undefined,
      belongsTo: () => true,
      send: async (text: string, options: SubmitOptions) => {
        sent.push({ profile, text, options });
        return { sessionId: "s1", admissionId: "a1", queued: false };
      },
    });
  const store = createTestDatabase();
  stores.push(store);
  await bindTestProfiles(store.db, hub, bots);
  return { db: store.db, hub, sent };
}

test("a new company's main Bot starts the setup once, out of sight and in no person's name", async () => {
  const { db, hub, sent } = await company();
  const [first, second] = await Promise.all([
    beginSetup(db, hub, OWNER, "tr", "study"),
    beginSetup(db, hub, OWNER, "tr", "study"),
  ]);
  assert.equal(first, true);
  assert.equal(second, true);
  assert.equal(await beginSetup(db, hub, OWNER, "tr", "study"), true);
  assert.match(sent[0]?.text ?? "", /study template/);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.profile, "default");
  assert.deepEqual(sent[0]?.options, { hidden: true });
  assert.match(sent[0]?.text ?? "", /references\/company\.md of your guide/);
  assert.match(sent[0]?.text ?? "", /Write to them in Turkish\./);
});

test("the welcome seeds the owner's menu once from the same choice as the chat", async () => {
  const { db, hub, sent } = await company();
  const [owner] = await db
    .insert(user)
    .values({
      id: "u1",
      name: OWNER.name,
      email: "owner@example.test",
      superadmin: true,
    })
    .returning();
  assert.ok(owner);
  const context = {
    db,
    trustedOrigins: [],
    hermes: async () => hub,
    session: {
      user: { ...owner, superadmin: true },
      session: {
        id: randomUUID(),
        token: randomUUID(),
        userId: owner.id,
        createdAt: new Date(),
        updatedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
      },
    },
  };
  await call(setupRouter.begin, { language: "en", purpose: "study" }, { context });
  const seeded = await readMenu(db, owner.id);
  assert.deepEqual(seeded.layout, [
    { title: null, items: ["waiting", "goals", "files", "board", "routines"] },
  ]);
  assert.match(sent[0]?.text ?? "", /study template/);
  await call(setupRouter.begin, { language: "en", purpose: "company" }, { context });
  assert.deepEqual(await readMenu(db, owner.id), seeded);
  assert.equal(sent.length, 1);
});

test("setup never hands company instructions to the first available Bot", async () => {
  const names = ["default", "ada"];
  const { db, hub, sent } = await company(names);
  names.shift();
  await assert.rejects(
    beginSetup(db, hub, OWNER, "en", "custom"),
    (error) => error instanceof BindingError && error.reason === "mismatch",
  );
  assert.deepEqual(sent, []);
});

test("a company with a goal or a second Bot is not set up again", async () => {
  const withGoal = await company();
  await withGoal.db
    .insert(goal)
    .values({ id: "goal-1", title: "Revenue", target: 10, unit: "USD" });
  assert.equal(await beginSetup(withGoal.db, withGoal.hub, OWNER, "en", "personal"), false);
  assert.equal(withGoal.sent.length, 0);

  const withBots = await company(["default", "ada"]);
  assert.equal(await beginSetup(withBots.db, withBots.hub, OWNER, "en", "company"), false);
  assert.equal(withBots.sent.length, 0);
});

test("the prompt names the owner's language in English", () => {
  assert.match(setupPrompt("Deniz", "en", "personal"), /Write to them in English\.$/);
});
