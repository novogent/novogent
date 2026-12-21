import assert from "node:assert/strict";
import { after, test } from "node:test";

import { goal } from "@novogent/db/schema/goals";
import { createTestDatabase } from "@novogent/db/testing";
import type { HermesHub, SubmitOptions } from "@novogent/hermes";

import { beginSetup, setupPrompt } from "./setup";

// The setup's start through its real reads: the database of a new installation and a stand-in hub
// that answers as the development Hermes (1.0.5) does for a company with only its main Bot.

const stores: { close(): void }[] = [];
after(() => stores.forEach((store) => store.close()));

const OWNER = { id: "person:u1", name: "Deniz" };

function company(bots: string[] = ["default"]) {
  const sent: { botId: string; text: string; options: SubmitOptions }[] = [];
  const hub = {
    listBots: async () => bots.map((name) => ({ name, is_default: name === "default" })),
    api: {
      request: async () => ({
        total: 0,
        profile_totals: Object.fromEntries(bots.map((b) => [b, 0])),
      }),
    },
    bot: (botId: string) => ({
      subscribe: () => () => undefined,
      belongsTo: () => true,
      send: async (text: string, options: SubmitOptions) => {
        sent.push({ botId, text, options });
        return { sessionId: "s1", admissionId: "a1", queued: false };
      },
    }),
  } as unknown as HermesHub;
  const store = createTestDatabase();
  stores.push(store);
  return { db: store.db, hub, sent };
}

test("a new company's main Bot starts the setup once, out of sight and in no person's name", async () => {
  const { db, hub, sent } = company();
  const [first, second] = await Promise.all([
    beginSetup(db, hub, OWNER, "tr"),
    beginSetup(db, hub, OWNER, "tr"),
  ]);
  assert.equal(first, true);
  assert.equal(second, true);
  assert.equal(await beginSetup(db, hub, OWNER, "tr"), true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.botId, "default");
  assert.deepEqual(sent[0]?.options, { hidden: true });
  assert.match(sent[0]?.text ?? "", /references\/company\.md of your guide/);
  assert.match(sent[0]?.text ?? "", /Write to them in Turkish\./);
});

test("setup never hands company instructions to the first available Bot", async () => {
  const { db, hub, sent } = company(["ada"]);
  assert.equal(await beginSetup(db, hub, OWNER, "en"), false);
  assert.deepEqual(sent, []);
});

test("a company with a goal or a second Bot is not set up again", async () => {
  const withGoal = company();
  await withGoal.db
    .insert(goal)
    .values({ id: "goal-1", title: "Revenue", target: 10, unit: "USD" });
  assert.equal(await beginSetup(withGoal.db, withGoal.hub, OWNER, "en"), false);
  assert.equal(withGoal.sent.length, 0);

  const withBots = company(["default", "ada"]);
  assert.equal(await beginSetup(withBots.db, withBots.hub, OWNER, "en"), false);
  assert.equal(withBots.sent.length, 0);
});

test("the prompt names the owner's language in English", () => {
  assert.match(setupPrompt("Deniz", "en"), /Write to them in English\.$/);
});
