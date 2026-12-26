import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { meetingNote } from "@novogent/db/schema/meetings";
import { trash } from "@novogent/db/schema/trash";
import { createTestDatabase } from "@novogent/db/testing";
import { ChatBusy, HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testConversation, testGrant, testPerson } from "../access/access.fixtures";
import type { Context } from "../context";
import { appRouter } from "../routers/index";
import type { Topic } from "../schemas/topics";
import { BindingError } from "./bindings";
import { botIdOf, directoryOf, discoverBots } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { followTrash } from "./trash";

async function setup(t: TestContext) {
  const store = createTestDatabase();
  const { db } = store;
  const home = await mkdtemp(join(tmpdir(), "novogent-trash-"));
  const hub = new HermesHub({ install: { home, agentDir: "unused", bin: "unused" } });
  t.after(async () => {
    await hub.close();
    store.close();
    await rm(home, { recursive: true, force: true });
  });
  await bindTestProfiles(db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  const row: Topic = {
    id: "pay",
    title: "Pay",
    preview: null,
    lastReply: null,
    failed: false,
    at: 20,
    startedAt: 10,
    messages: 2,
    running: false,
    pinned: false,
    archived: false,
  };
  const topics = [row];
  const hermes = { busy: false, topics };
  Object.assign(hub.bot("ada"), {
    listTopics: async ({ archived = false } = {}) =>
      topics.filter((r) => r.archived === archived).map((r) => ({ ...r })),
    archiveTopic: async (_: string, archived: boolean) => {
      row.archived = archived;
    },
    deleteTopic: async () => {
      if (hermes.busy) throw new ChatBusy();
      topics.length = 0;
    },
  });
  const source = { db, trustedOrigins: [], hermes: async () => hub };
  const as = (session: Context["session"]) => ({ context: { ...source, session } });
  const owner = as(await testPerson(db, "owner", { owner: true }));
  const mert = as(await testPerson(db, "mert"));
  await testGrant(db, "mert", ada, "message");
  await testConversation(db, "mert", ada, "pay", false);
  return { db, hub, ada, hermes, source, owner, mert };
}

test("a deleted topic leaves every list, shows only to its person and comes back", async (t) => {
  const { ada, hermes, owner, mert } = await setup(t);
  const listed = () => call(appRouter.topics.list, { botId: ada }, mert);
  const { trash: id } = await call(appRouter.topics.remove, { botId: ada, topic: "pay" }, mert);
  assert.ok(id);
  assert.equal(hermes.topics[0]?.archived, true);
  assert.deepEqual(await listed(), []);
  assert.deepEqual(await call(appRouter.topics.list, { botId: ada, archived: true }, mert), []);
  assert.deepEqual(await call(appRouter.trash.list, undefined, owner), []);
  const [entry] = await call(appRouter.trash.list, undefined, mert);
  assert.equal(entry?.name, "Pay");
  assert.equal(entry?.mine, true);

  await assert.rejects(call(appRouter.trash.restore, { id }, owner), { code: "NOT_FOUND" });
  await call(appRouter.trash.restore, { id }, mert);
  assert.deepEqual(
    (await listed()).map((topic) => topic.id),
    ["pay"],
  );
  assert.deepEqual(await call(appRouter.trash.list, undefined, mert), []);
});

test("after 30 days a topic goes for good, and one that cannot stays with the reason", async (t) => {
  const { db, ada, hermes, source, mert } = await setup(t);
  await call(appRouter.topics.remove, { botId: ada, topic: "pay" }, mert);
  const look = followTrash(source, () => undefined);
  await look();
  assert.equal((await db.select().from(trash)).length, 1, "nothing goes before its time");

  await db.update(trash).set({ deletedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) });
  hermes.busy = true;
  await look();
  assert.equal((await db.select().from(trash))[0]?.failure, "busy");
  hermes.busy = false;
  await look();
  assert.equal(hermes.topics.length, 1, "a failed one waits an hour for the next try");
  await db.update(trash).set({ triedAt: null });
  await look();
  assert.deepEqual(hermes.topics, []);
  assert.deepEqual(await db.select().from(trash), []);
});

test("a Bot's notes of calls wait 30 days with it and go for good with it", async (t) => {
  const { db, hub, ada, source } = await setup(t);
  for (const [id, botId] of [
    ["hers", ada],
    ["other", botIdOf(hub, "default")],
  ] as const)
    await db.insert(meetingNote).values({
      id,
      userId: "mert",
      botId,
      language: "en",
      state: "ended",
      startedAt: new Date(),
    });
  await directoryOf(db).putAway(ada, { name: "Ada", deletedBy: "owner" });
  // Hermes has no such profile any more, which counts as deleted.
  const home = await hub.discover();
  const profiles = home.profiles.filter(({ profile }) => profile.name !== "ada");
  hub.discover = async () => ({ ...home, profiles });
  const look = followTrash(source, () => undefined);
  await look();
  assert.equal((await db.select().from(meetingNote)).length, 2, "nothing goes before its time");

  await db.update(trash).set({ deletedAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) });
  await look();
  assert.deepEqual(
    (await db.select().from(meetingNote)).map(({ id }) => id),
    ["other"],
  );
});

test("a deleted Bot stays out of the company until it is restored under the same ID", async (t) => {
  const { db, hub, ada, owner, mert } = await setup(t);
  const directory = directoryOf(db);
  const main = botIdOf(hub, "default");
  await assert.rejects(directory.putAway(main, { name: "Main", deletedBy: null }), BindingError);

  const row = await directory.putAway(ada, { name: "Ada", deletedBy: "owner" });
  const names = async () => (await discoverBots(hub)).map((bot) => bot.profile.name);
  assert.deepEqual(await names(), ["default"], "Hermes still lists its profile");
  assert.equal((await call(appRouter.trash.list, undefined, owner))[0]?.name, "Ada");
  assert.deepEqual(await call(appRouter.trash.list, undefined, mert), []);

  await directory.bringBack(row);
  assert.deepEqual(await names(), ["default", "ada"]);
  assert.equal(botIdOf(hub, "ada"), ada);
  await assert.rejects(directory.bringBack(row), BindingError);
});
