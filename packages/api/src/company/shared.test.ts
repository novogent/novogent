import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { grantSoleOwner } from "@novogent/auth/bot-access";
import { readSharedOne } from "@novogent/auth/shared-conversations";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub, type Topic } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testGrant, testPerson } from "../access/access.fixtures";
import type { Context } from "../context";
import { appRouter } from "../routers/index";
import { listAudit } from "./audit";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { openRooms } from "./rooms";
import { inSharedTopic, openShared, PersonNotAllowed, sameAudience } from "./shared";
import { accessFor } from "../access/access";

// Three people on one Bot, and a second Bot only two of them share, on a real database. The hub's
// Bots keep topics as Hermes does: for whoever asks.

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
let bora: string;
let deniz: Context["session"];
let mert: Context["session"];
let selin: Context["session"];

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  const rows: Topic[] = [];
  let made = 0;
  Object.assign(hub.bot("ada"), {
    personChat: async () => `private-${(made += 1)}`,
    listTopics: async ({ archived = false } = {}) => (archived ? [] : [...rows]),
    createTopic: async (title?: string) => {
      const row: Topic = {
        id: `topic-${(made += 1)}`,
        title: title ?? null,
        preview: null,
        lastReply: null,
        at: 1,
        startedAt: Date.now(),
        messages: 0,
        running: false,
        pinned: false,
        archived: false,
      };
      rows.push(row);
      return row;
    },
    renameTopic: async () => undefined,
    subscribe: () => () => undefined,
  });
  deniz = await testPerson(store.db, "deniz", { owner: true });
  await grantSoleOwner(store.db);
  await testGrant(store.db, "deniz", ada, "message", "share");
  await testGrant(store.db, "deniz", bora, "share");
  mert = await testPerson(store.db, "mert");
  await testGrant(store.db, "mert", ada, "share");
  await testGrant(store.db, "mert", bora, "share");
  selin = await testPerson(store.db, "selin");
  await testGrant(store.db, "selin", ada, "message", "share");
});
afterEach(() => store.close());

const as = (session: Context["session"]) => ({
  context: {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: async () => hub,
  } satisfies Context,
});
const code = (wanted: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === wanted;
const idsFor = async (session: Context["session"]) =>
  (await call(appRouter.topics.list, { botId: ada }, as(session))).map(({ id }) => id);

const start = (people = ["mert"]) =>
  call(appRouter.topics.create, { botId: ada, title: "Launch", people }, as(deniz));

test("a shared topic opens for the people picked, with who reads it, and for nobody else", async () => {
  const picked = await call(appRouter.shared.people, { botIds: [ada, bora] }, as(deniz));
  assert.deepEqual(
    picked.map(({ id }) => id),
    ["mert"],
  );
  const own = await call(appRouter.topics.create, { botId: ada, title: "Launch" }, as(deniz));
  const shared = await start();
  assert.notEqual(shared.id, own.id, "the person's own topic of that name is not opened to others");
  assert.deepEqual(
    shared.audience?.people.map(({ id }) => id),
    ["deniz", "mert"],
  );
  assert.equal(shared.audience?.host, "deniz");
  assert.deepEqual(await idsFor(mert), [shared.id]);
  assert.deepEqual(await idsFor(selin), []);

  const at = { botId: ada, topic: shared.id };
  await call(appRouter.pins.list, at, as(mert));
  // Holding every right on the Bot opens no conversation the person was not picked for.
  await assert.rejects(call(appRouter.pins.list, at, as(selin)), code("NOT_FOUND"));
  await assert.rejects(
    call(appRouter.shared.remove, { id: shared.id, userId: "mert" }, as(selin)),
    code("NOT_FOUND"),
  );
  await assert.rejects(
    call(appRouter.topics.rename, { ...at, title: "Mine" }, as(mert)),
    code("FORBIDDEN"),
  );
  await assert.rejects(call(appRouter.pins.list, { botId: ada }, as(mert)), code("FORBIDDEN"));
});

test("somebody without the shared right is never brought in", async () => {
  await testGrant(store.db, "mert", ada, "message");
  await assert.rejects(start(), code("PERSON_NOT_ALLOWED"));
  assert.deepEqual(await idsFor(mert), []);
});

test("whoever is out stays out, the rest go on, and a message for the old readers is held", async () => {
  const { id, audience } = await start(["mert", "selin"]);
  const at = { botId: ada, topic: id };
  assert.equal(await sameAudience(store.db, id, audience?.revision), true);
  await assert.rejects(
    call(appRouter.shared.remove, { id, userId: "selin" }, as(mert)),
    code("FORBIDDEN"),
  );
  await call(appRouter.shared.remove, { id, userId: "selin" }, as(deniz));
  assert.equal(await sameAudience(store.db, id, audience?.revision), false);
  assert.equal(await sameAudience(store.db, id, undefined), false);
  await assert.rejects(call(appRouter.pins.list, at, as(selin)), code("NOT_FOUND"));
  await call(appRouter.pins.list, at, as(mert));

  // Access taken and given back brings nobody back in.
  await testGrant(store.db, "mert", ada);
  await testGrant(store.db, "mert", ada, "share");
  await assert.rejects(call(appRouter.pins.list, at, as(mert)), code("NOT_FOUND"));
  assert.deepEqual(
    (await readSharedOne(store.db, id))?.people.map((each) => each.id),
    ["deniz"],
  );

  const { entries } = await listAudit(store.db, { limit: 10, subjects: ["sharedConversation"] });
  assert.deepEqual(
    entries.map((entry) => entry.subject === "sharedConversation" && [entry.left, entry.undoable]),
    [
      ["selin", false],
      [null, false],
    ],
  );
});

test("a group opens for its people alone, and one nobody recorded for who was alone then", async () => {
  await openShared(
    store.db,
    { kind: "person", id: "deniz" },
    { id: "g-1", kind: "group", createdBy: "deniz", botIds: [ada, bora], people: ["mert"] },
  );
  await assert.rejects(
    openShared(
      store.db,
      { kind: "person", id: "deniz" },
      { id: "g-2", kind: "group", createdBy: "deniz", botIds: [ada, bora], people: ["selin"] },
    ),
    PersonNotAllowed,
  );
  await testGrant(store.db, "selin", bora, "share");
  const rooms = [
    { id: "g-1", botIds: [ada, bora], createdAt: Date.now() },
    { id: "g-new", botIds: [ada, bora], createdAt: Date.now() + 60_000 },
  ];
  const open = async (id: string) => [
    ...(await openRooms(store.db, await accessFor({ db: store.db }, id), rooms)).keys(),
  ];
  assert.deepEqual(await open("mert"), ["g-1"]);
  assert.deepEqual(await open("selin"), []);
  await assert.rejects(
    call(appRouter.groups.send, { groupId: "g-1", id: "m1", text: "Hi" }, as(selin)),
    code("NOT_FOUND"),
  );
});

test("a turn in a shared topic is known by its session", async () => {
  const own = await call(appRouter.topics.create, { botId: ada }, as(deniz));
  const source = as(deniz).context;
  assert.equal(await inSharedTopic(source, ada, own.id), false);
  const { id } = await start();
  assert.equal(await inSharedTopic(source, ada, id), true);
});
