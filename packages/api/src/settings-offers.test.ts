import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub, type TranscriptRow } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import { testPerson } from "./access/access.fixtures";
import type { RequestChat } from "./request-card";
import { botIdOf } from "./company/identity";
import { bindTestProfiles } from "./company/identity.fixtures";
import { readRecord, startRecord } from "./company/onboarding-record";
import { readPolicy } from "./company/policy";
import type { SettingChoice } from "./schemas/settings-offers";
import { answerOffer, offerSettingsArgs, readOffer } from "./settings-offers";

// A person's answer to the settings a Bot offered, through the policy's real procedures. The chat is
// its stored rows alone, and no Bot's own settings are read, so nothing here reaches Hermes.

let store: TestDatabase;
let hub: HermesHub;
let main: string;

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  await bindTestProfiles(store.db, hub, ["default"]);
  main = botIdOf(hub, "default");
});
afterEach(async () => {
  await hub.close();
  store.close();
});

const suggested: SettingChoice[] = [
  { setting: "advice", value: "always" },
  { setting: "spendLimit", value: 80 },
];

function chatWith(callId: string) {
  const told: string[] = [];
  const rows: TranscriptRow[] = [
    {
      role: "tool",
      name: "offer_settings",
      tool_call_id: callId,
      args: { settings: suggested, reason: "They suit a team" },
      timestamp: 1000,
    },
  ];
  const chat: RequestChat = {
    db: store.db,
    key: `${main}/${callId}`,
    origins: [],
    read: () => Promise.resolve({ rows, nextCursor: null }),
    tell: (text) => {
      told.push(text);
      rows.push({ role: "user", content: text });
      return Promise.resolve();
    },
  };
  return { chat, told };
}

const signedIn = (session: Session) => ({
  db: store.db,
  hermes: () => Promise.reject(new Error("These calls never reach Hermes")),
  trustedOrigins: [],
  session,
});

async function revisionFor(session: Session, chat: RequestChat, callId: string): Promise<string> {
  const card = await readOffer(signedIn(session), chat, { botId: main, callId });
  assert.ok(card.state === "waiting");
  return card.revision;
}

test("an owner applies their own choices at once, the Bot hears them, and the setup's first step is done", async () => {
  const owner = await testPerson(store.db, "olga", { owner: true, on: [main] });
  await startRecord(store.db, owner.user.id, { botId: main, purpose: "company" });
  const { chat, told } = chatWith("call-1");
  const at = { botId: main, callId: "call-1" };
  const card = await readOffer(signedIn(owner), chat, at);
  assert.ok(card.state === "waiting" && card.allowed);
  assert.deepEqual(card.suggested, suggested);
  assert.deepEqual(card.current, [
    { setting: "advice", value: "matters" },
    { setting: "spendLimit", value: 50 },
  ]);

  const choices: SettingChoice[] = [
    { setting: "advice", value: "always" },
    { setting: "spendLimit", value: 12.5 },
  ];
  const answer = { ...at, revision: card.revision, choices };
  assert.deepEqual(await answerOffer(signedIn(owner), chat, answer), { outcome: "applied" });
  const { policy } = await readPolicy(store.db);
  assert.deepEqual([policy.advice, policy.spendLimitCents], ["always", 1250]);
  assert.match(told[0] ?? "", /^\[Novogent settings call-1 applied\]\n/);
  assert.match(told[0] ?? "", /spendLimit: \$12\.5/);
  assert.match(told[0] ?? "", /differently from you for spendLimit/);
  assert.deepEqual((await readRecord(store.db))?.settled, { preferences: "done" });
  // A second device's press finds it settled and writes nothing again.
  assert.deepEqual(await answerOffer(signedIn(owner), chat, { ...answer, choices: null }), {
    outcome: "applied",
  });
  assert.equal(told.length, 1);
  assert.deepEqual(await readOffer(signedIn(owner), chat, at), {
    state: "answered",
    outcome: "applied",
  });
});

test("a member applies none of the workspace's settings, and choices the card does not hold are refused", async () => {
  const owner = await testPerson(store.db, "olga", { owner: true, on: [main] });
  const member = await testPerson(store.db, "mert", { on: [main] });
  const { chat, told } = chatWith("call-2");
  const at = { botId: main, callId: "call-2" };
  const card = await readOffer(signedIn(member), chat, at);
  assert.ok(card.state === "waiting" && !card.allowed);
  assert.deepEqual(card.current, []);
  assert.deepEqual(
    await answerOffer(signedIn(member), chat, {
      ...at,
      revision: card.revision,
      choices: suggested,
    }),
    { outcome: "forbidden" },
  );
  await assert.rejects(
    answerOffer(signedIn(owner), chat, {
      ...at,
      revision: await revisionFor(owner, chat, "call-2"),
      choices: [{ setting: "holdSends", value: false }],
    }),
    (error) => error instanceof ORPCError && error.code === "BAD_REQUEST",
  );
  assert.equal((await readPolicy(store.db)).updatedAt, null);
  assert.deepEqual(told, []);
});

test("an owner who declines keeps every setting, and the step counts as skipped", async () => {
  const owner = await testPerson(store.db, "olga", { owner: true, on: [main] });
  await startRecord(store.db, owner.user.id, { botId: main, purpose: null });
  const { chat, told } = chatWith("call-3");
  const revision = await revisionFor(owner, chat, "call-3");
  assert.deepEqual(
    await answerOffer(signedIn(owner), chat, {
      botId: main,
      callId: "call-3",
      revision,
      choices: null,
    }),
    { outcome: "declined" },
  );
  assert.equal((await readPolicy(store.db)).updatedAt, null);
  assert.match(told[0] ?? "", /^\[Novogent settings call-3 declined\]\n/);
  assert.deepEqual((await readRecord(store.db))?.settled, { preferences: "skipped" });
});

test("an offer names each setting once and only the ones a card can hold", () => {
  const offer = (settings: unknown) =>
    offerSettingsArgs.safeParse({ settings, reason: "Why" }).success;
  assert.ok(offer(suggested));
  assert.ok(!offer([suggested[0], suggested[0]]));
  assert.ok(!offer([{ setting: "approvalMode", value: "off" }]));
  assert.ok(!offer([{ setting: "advice", value: true }]));
});
