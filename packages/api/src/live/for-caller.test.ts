import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";

import { accessChanged } from "@novogent/auth/bot-access";
import { botBinding } from "@novogent/db/schema/installations";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { eq } from "drizzle-orm";

import { testConversation, testGrant, testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { openShared } from "../company/shared";
import type { Group } from "../schemas/groups";
import type { LiveEvent } from "../schemas/live";
import { RESTING, type SharedRoster } from "../schemas/roster";
import { forCaller } from "./for-caller";

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

test("two people on one Bot each hear their own message once, and only what they share of the rest", async () => {
  await testPerson(store.db, "owner", { owner: true });
  await testPerson(store.db, "mert");
  await testPerson(store.db, "ece");
  const hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  await testGrant(store.db, "mert", ada, "message", "share");
  await testGrant(store.db, "ece", ada, "message", "share", "assign");
  await testConversation(store.db, "mert", ada, "chat-mert", true);
  await testConversation(store.db, "ece", ada, "chat-ece", true);
  const { db } = store;
  const by = { kind: "person", id: "ece" } as const;
  const shared = { id: "topic-both", kind: "topic", createdBy: "ece", botIds: [ada] } as const;
  await openShared(db, by, { ...shared, botIds: [ada], people: ["mert"] });
  await openShared(db, by, { ...shared, id: "topic-ece", botIds: [ada], people: [] });

  const work = { groupId: null, source: null, waiting: false };
  const said = (session: string) => ({
    session,
    live: RESTING,
    last: { text: `Reply in ${session}`, at: 1 },
    followed: true,
  });
  const bot = { id: ada, name: "Ada", isDefault: false, description: "" };
  const roster = {
    status: "ready",
    sections: [],
    canSort: false,
    bots: [
      {
        bot,
        live: RESTING,
        last: { text: "Reply in the Bot Chat", at: 1 },
        sectionId: null,
        reachable: true,
        people: [said("chat-mert"), said("chat-ece")],
        elsewhere: [
          { kind: "chat", ...work, title: "Launch plan", session: "topic-both" },
          { kind: "chat", ...work, title: "Salary talk", session: "topic-ece" },
          { kind: "task", ...work, title: "Pay the bill", card: null },
        ],
      },
    ],
  } as unknown as SharedRoster;
  const heard = { mert: [] as LiveEvent[], ece: [] as LiveEvent[], owner: [] as LiveEvent[] };
  const names = ["mert", "ece", "owner"] as const;
  const streams = names.map((name) => forCaller({ db }, name, (event) => heard[name].push(event)));
  for (const stream of streams) stream.receive({ type: "roster", roster });
  await wait(80);
  for (const stream of streams) stream.stop();

  const [mert, ece, owner] = names.map((name) => JSON.stringify(heard[name]));
  for (const name of names) assert.equal(heard[name].length, 1);
  assert.equal(mert?.split("Reply in chat-mert").length, 2);
  assert.equal(ece?.split("Reply in chat-ece").length, 2);
  for (const payload of [mert, ece]) assert.match(payload ?? "", /Launch plan/);
  assert.match(ece ?? "", /Salary talk.*Pay the bill/);
  assert.doesNotMatch(mert ?? "", /chat-ece|topic-|Salary|Pay the bill|Bot Chat/);
  // An owner reads the work of every Bot, and nothing of what people say to it.
  assert.match(owner ?? "", /Pay the bill/);
  assert.doesNotMatch(owner ?? "", /Reply in|topic-|Launch|Salary/);
});

test("a live stream carries only its person's groups, and follows a right given and taken", async () => {
  await testPerson(store.db, "owner", { owner: true });
  await testPerson(store.db, "mert");
  const hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  const [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  await testGrant(store.db, "mert", ada, "share");

  const heard: LiveEvent[] = [];
  const stream = forCaller({ db: store.db }, "mert", (event) => heard.push(event));
  const seat = (botId: string) => ({ botId, handle: botId.slice(2, 8), name: botId });
  stream.receive({ type: "requests", requests: null });
  stream.receive({
    type: "groups",
    groups: {
      status: "ready",
      groups: [
        {
          id: "g-1",
          name: "Launch",
          createdAt: 0,
          members: [seat(ada), seat(bora)],
          at: 0,
          seq: 1,
          working: false,
          waiting: false,
          recent: [],
        },
      ],
    },
  });
  const names = async () => {
    await wait(50);
    assert.ok(heard.every(({ type }) => type === "groups"));
    const last = heard.at(-1);
    return last?.type === "groups" ? last.groups.groups.map(({ name }) => name) : null;
  };
  assert.deepEqual(await names(), []);
  await testGrant(store.db, "mert", bora, "share");
  accessChanged(store.db);
  assert.deepEqual(await names(), [], "the rights alone bring nobody into a group");
  await testGrant(store.db, "owner", ada, "share");
  await testGrant(store.db, "owner", bora, "share");
  await openShared(
    store.db,
    { kind: "person", id: "owner" },
    { id: "g-1", kind: "group", createdBy: "owner", botIds: [ada, bora], people: ["mert"] },
  );
  assert.deepEqual(await names(), ["Launch"]);
  await testGrant(store.db, "mert", ada);
  accessChanged(store.db);
  assert.deepEqual(await names(), []);
  stream.stop();
});

test("a group that lost a Bot is named to its host and an owner alone, with nothing said in it", async () => {
  const { db } = store;
  await testPerson(db, "owner", { owner: true });
  const hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(db, hub, ["default", "ada", "bora"]);
  const [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  for (const name of ["mert", "ece"]) {
    await testPerson(db, name);
    for (const botId of [ada, bora]) await testGrant(db, name, botId, "share");
  }
  await openShared(
    db,
    { kind: "person", id: "mert" },
    { id: "g-1", kind: "group", createdBy: "mert", botIds: [ada, bora], people: ["ece"] },
  );
  await db.update(botBinding).set({ retiredAt: new Date() }).where(eq(botBinding.botId, bora));

  const from = { kind: "person", id: "mert", name: "Mert" } as const;
  const members = [ada, bora].map((botId) => ({ botId, handle: "bot", name: "Bot" }));
  const group: Group = {
    id: "g-1",
    name: "Launch",
    createdAt: 1,
    members,
    audience: {
      people: [{ id: "ece", name: "Ece" }],
      everyone: false,
      host: "mert",
      revision: "r",
    },
    at: 9,
    seq: 7,
    working: true,
    waiting: true,
    recent: [{ kind: "said", id: "m-1", seq: 7, at: 9, from, text: "Salary talk" }],
  };
  const listed = async (name: string) => {
    const heard: LiveEvent[] = [];
    const stream = forCaller({ db }, name, (event) => heard.push(event));
    stream.receive({ type: "groups", groups: { status: "ready", groups: [group] } });
    await wait(50);
    stream.stop();
    const last = heard.at(-1);
    return last?.type === "groups" ? last.groups.groups : null;
  };
  const closed = {
    id: "g-1",
    name: "Launch",
    createdAt: 1,
    members,
    at: 1,
    seq: 0,
    working: false,
    waiting: false,
    recent: [],
    closed: true,
  };
  assert.deepEqual(await listed("mert"), [closed]);
  assert.deepEqual(await listed("owner"), [closed]);
  assert.deepEqual(await listed("ece"), []);
});
