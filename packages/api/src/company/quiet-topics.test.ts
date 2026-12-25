import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { reminder } from "@novogent/db/schema/reminders";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub, type Topic } from "@novogent/hermes";

import { testConversation, testPerson } from "../access/access.fixtures";
import { topicView } from "../schemas/topic-id";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { isQuiet, markBack } from "./quiet-marks";
import { followQuietTopics } from "./quiet-topics";

const DAY = 24 * 60 * 60_000;
const now = Date.now();

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
let rows: Topic[];

const topic = (id: string, over: Partial<Topic> = {}): Topic => ({
  id,
  title: id,
  preview: null,
  lastReply: null,
  failed: false,
  at: now - 31 * DAY,
  startedAt: now - 90 * DAY,
  messages: 4,
  running: false,
  pinned: false,
  archived: false,
  ...over,
});

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
  await testPerson(store.db, "deniz", { owner: true });
  Object.assign(hub.bot("default"), { listTopics: async () => [] });
  Object.assign(hub.bot("ada"), {
    listTopics: async ({ archived = false } = {}) =>
      rows.filter((row) => row.archived === archived).map((row) => ({ ...row })),
    archiveTopic: async (id: string, archived: boolean) => {
      for (const row of rows) if (row.id === id) row.archived = archived;
    },
  });
});
afterEach(() => store.close());

const look = (at = now) =>
  followQuietTopics({ db: store.db, hermes: async () => hub }, (line) => assert.fail(line))(at);
const archived = () => rows.flatMap((row) => (row.archived ? [row.id] : []));

test("a topic quiet for 30 days is archived, and a later message there brings it back", async () => {
  rows = [topic("old"), topic("recent", { at: now - 29 * DAY })];
  for (const { id } of rows) await testConversation(store.db, "deniz", ada, id, false);
  await look();
  assert.deepEqual(archived(), ["old"]);
  assert.equal(await isQuiet(store.db, { botId: ada, topic: "old" }), true);
  for (const row of rows) if (row.id === "old") row.at = now + DAY;
  await look(now + DAY);
  assert.deepEqual(archived(), []);
  assert.equal(await isQuiet(store.db, { botId: ada, topic: "old" }), false);
});

test("a pinned, working, awaited, returned or unrecorded topic stays where it is", async () => {
  rows = [
    topic("pinned", { pinned: true }),
    topic("working", { running: true }),
    topic("awaited"),
    topic("returned"),
  ];
  for (const { id } of rows) await testConversation(store.db, "deniz", ada, id, false);
  rows.push(topic("nobodys"));
  await store.db.insert(reminder).values({
    id: "r1",
    userId: "deniz",
    chat: topicView(ada, "awaited"),
    role: "assistant",
    text: "Ask again",
    remindAt: new Date(now + DAY),
  });
  await markBack(store.db, { botId: ada, topic: "returned" }, new Date(now - DAY));
  await look();
  assert.deepEqual(archived(), []);
});
