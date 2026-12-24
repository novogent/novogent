import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { grantSoleOwner } from "@novogent/auth/bot-access";
import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub, NoSuchTopic, type Topic } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import { testConversation, testGrant, testPerson } from "../access/access.fixtures";
import type { Context } from "../context";
import { appRouter } from "../routers/index";
import { conversationFor, personChatTitle, recheckMain } from "./conversations";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { openShared } from "./shared";

// Two people and one Bot, on a real database. The hub's Bot stands in for Hermes's session store:
// it finds a person's chat by its title and lists every topic whoever asks, as Hermes does.

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
let deniz: Context["session"];
let rows: Topic[];
let chats: Map<string, string>;
let stopped: (string | null)[];
/** Sessions Hermes holds under some other title. */
let held: Set<string>;

const topic = (id: string, over: Partial<Topic> = {}): Topic => ({
  id,
  title: id,
  preview: null,
  lastReply: null,
  failed: false,
  at: 1,
  startedAt: Date.now(),
  messages: 0,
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
  rows = [];
  chats = new Map();
  stopped = [];
  let made = 0;
  Object.assign(hub.bot("ada"), {
    personChat: async (title: string) => {
      const session = chats.get(title) ?? `private-${(made += 1)}`;
      chats.set(title, session);
      return session;
    },
    listTopics: async ({ archived = false } = {}) => (archived ? [] : [...rows]),
    createTopic: async (title?: string) => {
      const taken = rows.some((row) => row.title === title);
      const row = topic(`topic-${(made += 1)}`, { title: taken ? `${title} #2` : (title ?? null) });
      rows.push(row);
      return row;
    },
    pinTopic: async () => undefined,
    renameTopic: async () => undefined,
    interrupt: async (session: string | null = null) => void stopped.push(session),
    subscribe: () => () => undefined,
  });
  held = new Set();
  hub.api.request = async (_method, path, { schema }) => {
    const id = decodeURIComponent(path.slice("/api/sessions/".length));
    if (!held.has(id) && ![...chats.values()].includes(id))
      throw new HermesApiError("Session not found", 404);
    return schema.parse({ id, source: "desktop" });
  };
  deniz = await testPerson(store.db, "deniz", { owner: true });
});
afterEach(() => store.close());

const contextOf = (session: Context["session"]): Context => ({
  session,
  db: store.db,
  trustedOrigins: [],
  hermes: async () => hub,
});
const source = () => ({ db: store.db, hermes: async () => hub });

/** Mert arrives after Deniz worked with the Bot alone. */
async function joins(id = "mert") {
  const session = await testPerson(store.db, id);
  await store.db
    .update(user)
    .set({ createdAt: new Date(Date.now() + 1000) })
    .where(eq(user.id, id));
  await testGrant(store.db, id, ada, "message");
  return session;
}

test("a session that took a person's chat title is not their chat, and the recorded one stays theirs", async () => {
  await grantSoleOwner(store.db);
  await joins();
  const title = personChatTitle(ada, "mert");
  await openShared(
    store.db,
    { kind: "person", id: "deniz" },
    { id: "read-by-others", kind: "topic", createdBy: "deniz", botIds: [ada], people: [] },
  );
  await testConversation(store.db, "deniz", ada, "deniz-topic", false);
  for (const squatter of ["read-by-others", "deniz-topic"]) {
    chats.set(title, squatter);
    await assert.rejects(conversationFor(source(), ada, "mert", null), NoSuchTopic);
  }
  chats.clear();
  const own = await conversationFor(source(), ada, "mert", null);
  assert.ok(own);
  // The person's chat got another name, and somebody's topic its old one.
  held.add(own);
  chats.set(title, "deniz-topic");
  recheckMain(source(), ada, "mert");
  assert.equal(await conversationFor(source(), ada, "mert", null), own);
});

const missing = (error: unknown) => error instanceof ORPCError && error.code === "NOT_FOUND";

test("whoever was alone with a Bot keeps its Bot Chat, and the next person gets one chat of their own", async () => {
  await grantSoleOwner(store.db);
  const mert = await joins();
  assert.equal(await conversationFor(source(), ada, "deniz", null), null);
  const opened = await Promise.all(
    [1, 2, 3].map(() => conversationFor(source(), ada, "mert", null)),
  );
  const [own] = opened;
  assert.ok(own);
  assert.deepEqual(new Set(opened), new Set([own]));
  assert.deepEqual([...chats.keys()], [personChatTitle(ada, "mert")]);

  for (const session of [deniz, mert])
    await call(appRouter.bots.stop, { botId: ada }, { context: contextOf(session) });
  assert.deepEqual(stopped, [null, own]);
});

test("a Bot Chat nobody was alone with opens for nobody", async () => {
  await joins();
  const both = await Promise.all(
    ["deniz", "mert"].map((id) => conversationFor(source(), ada, id, null)),
  );
  assert.ok(both.every((session) => session !== null));
  assert.notEqual(both[0], both[1]);
});

test("a copied reference to somebody else's conversation reads as none and reaches nothing", async () => {
  await grantSoleOwner(store.db);
  const context = contextOf(deniz);
  const theirs = await call(appRouter.topics.create, { botId: ada, title: "Pay" }, { context });
  const mert = await joins();
  const own = await conversationFor(source(), ada, "mert", null);
  assert.ok(own);
  const visitor = { context: contextOf(mert) };
  const copied = { botId: ada, topic: theirs.id };
  assert.deepEqual(await call(appRouter.topics.list, { botId: ada }, visitor), []);
  await assert.rejects(call(appRouter.bots.stop, copied, visitor), missing);
  await assert.rejects(call(appRouter.pins.list, copied, visitor), missing);
  await assert.rejects(call(appRouter.topics.pin, { ...copied, pinned: true }, visitor), missing);
  await assert.rejects(
    call(appRouter.topics.rename, { ...copied, title: "Mine" }, visitor),
    missing,
  );
  // An owner reads another person's chat no more than anyone else does.
  await assert.rejects(call(appRouter.bots.stop, { botId: ada, topic: own }, { context }), missing);
  assert.deepEqual(stopped, []);
  // A person's main chat is no topic, so nothing renames or pins it away.
  await assert.rejects(
    call(appRouter.topics.pin, { botId: ada, topic: own, pinned: true }, visitor),
    missing,
  );
});

test("a person's pinned topics keep their order and icons, and nobody else's are changed", async () => {
  await grantSoleOwner(store.db);
  const own = { context: contextOf(deniz) };
  const made: string[] = [];
  for (const title of ["One", "Two", "Three"])
    made.push((await call(appRouter.topics.create, { botId: ada, title }, own)).id);
  const [one, two, three] = made;
  assert.ok(one && two && three);
  for (const row of rows) row.pinned = row.id !== three;
  await call(appRouter.topics.setIcon, { botId: ada, topic: two, icon: "rocket" }, own);
  const mert = { context: contextOf(await joins()) };
  await assert.rejects(
    call(appRouter.topics.setIcon, { botId: ada, topic: two, icon: "no-such-icon" }, own),
    { code: "BAD_REQUEST" },
  );
  await assert.rejects(
    call(appRouter.topics.setIcon, { botId: ada, topic: two, icon: null }, mert),
    missing,
  );
  await call(appRouter.topics.order, { botId: ada, topics: [one, two] }, mert);
  // An unpinned topic stays under the pinned ones wherever the order names it.
  await call(appRouter.topics.order, { botId: ada, topics: [three, two, one] }, own);
  const listed = await call(appRouter.topics.list, { botId: ada }, own);
  assert.deepEqual(
    listed.map(({ id, icon }) => [id, icon?.name]),
    [
      [two, "rocket"],
      [one, undefined],
      [three, undefined],
    ],
  );
});

test("topics follow the pinned ones by their last activity, one at work first", async () => {
  await grantSoleOwner(store.db);
  const own = { context: contextOf(deniz) };
  for (const title of ["Pinned", "Old", "Quiet", "Recent", "Working"])
    await call(appRouter.topics.create, { botId: ada, title }, own);
  const moved: Record<string, Partial<Topic>> = {
    Pinned: { at: 1, pinned: true },
    Old: { at: 2 },
    Quiet: { at: null, startedAt: 1 },
    Recent: { at: 9 },
    Working: { at: 3, running: true },
  };
  for (const row of rows) Object.assign(row, moved[row.title ?? ""]);
  const listed = await call(appRouter.topics.list, { botId: ada }, own);
  assert.deepEqual(
    listed.map(({ title }) => title),
    ["Pinned", "Working", "Recent", "Old", "Quiet"],
  );
});

test("the same topic title gives two people two topics, and each reads the title they gave", async () => {
  await grantSoleOwner(store.db);
  const context = contextOf(deniz);
  const input = { botId: ada, title: "Pay" };
  const first = await call(appRouter.topics.create, input, { context });
  const mert = { context: contextOf(await joins()) };
  const second = await call(appRouter.topics.create, input, mert);
  assert.notEqual(first.id, second.id);
  assert.equal(second.title, "Pay");
  assert.equal((await call(appRouter.topics.create, input, mert)).id, second.id);
  const listed = await call(appRouter.topics.list, { botId: ada }, mert);
  assert.deepEqual(
    listed.map(({ id, title }) => [id, title]),
    [[second.id, "Pay"]],
  );
});

test("a topic from before the others came opens for who was alone; one from after opens for nobody", async () => {
  await grantSoleOwner(store.db);
  const mert = await joins();
  rows.push(topic("old", { startedAt: Date.now() - 60_000 }));
  rows.push(topic("unsure", { startedAt: Date.now() + 60_000 }));
  const listed = await call(appRouter.topics.list, { botId: ada }, { context: contextOf(deniz) });
  assert.deepEqual(
    listed.map(({ id }) => id),
    ["old"],
  );
  assert.deepEqual(
    await call(appRouter.topics.list, { botId: ada }, { context: contextOf(mert) }),
    [],
  );
  for (const id of ["deniz", "mert"])
    await assert.rejects(conversationFor(source(), ada, id, "unsure"), NoSuchTopic);
});

test("a chat Hermes lost is made again for the same person", async () => {
  await joins();
  const lost = await conversationFor(source(), ada, "mert", null);
  chats.clear();
  recheckMain(source(), ada, "mert");
  const next = await conversationFor(source(), ada, "mert", null);
  assert.notEqual(next, lost);
  await assert.rejects(conversationFor(source(), ada, "mert", lost), NoSuchTopic);
});
