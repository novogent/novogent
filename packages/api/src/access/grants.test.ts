import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import {
  AccessConflict,
  AccessTargetNotFound,
  ALL_RIGHTS,
  followAccess,
  grantEarlierAccounts,
  grantMaker,
  grantSoleOwner,
  mayReadChannels,
  NO_RIGHTS,
  readAccess,
  readLinks,
  writeAccessIn,
  writeReaderIn,
  type BotRights,
} from "@novogent/auth/bot-access";
import { NO_PERMISSIONS, permissionsOf } from "@novogent/auth/people";
import { aloneUntil, BOT_CHAT, holderOf } from "@novogent/auth/conversations";
import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { sharedConversationPerson } from "@novogent/db/schema/shared";
import { appAccess, appReader } from "@novogent/db/schema/apps";
import { auditEntry } from "@novogent/db/schema/company";
import { openSharedIn, readSharedOne } from "@novogent/auth/shared-conversations";
import { HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { listAudit, NotUndoable, undoChange } from "../company/audit";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { botAccessRouter } from "../routers/bot-access";
import { testGrant, testPerson } from "./access.fixtures";

let store: TestDatabase;
let hub: HermesHub;
const owner = { kind: "person", id: "owner" } as const;

beforeEach(() => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
});
afterEach(() => store.close());

const rightsOf = async (userId: string, botId: string) =>
  (await readAccess(store.db, userId)).get(botId);
const write = (userId: string, botId: string, next: BotRights, expected?: BotRights) =>
  store.db.transaction((tx) =>
    writeAccessIn(tx, owner, { userId, botId }, next, expected ? { expected } : {}),
  );
const undo = (id: string) => undoChange(store.db, owner, id);

test("a company that comes with several accounts keeps them all at work, and its first owner the chats", async () => {
  await testPerson(store.db, "mert");
  const early = new Date(Date.now() - 60_000);
  await store.db.update(user).set({ createdAt: early });
  await testPerson(store.db, "owner", { owner: true });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  const main = botIdOf(hub, "default");
  const topicAt = Date.now();
  assert.deepEqual(await grantEarlierAccounts(store.db), { owner: "owner", people: 2 });
  assert.deepEqual(await rightsOf("owner", ada), ALL_RIGHTS);
  assert.deepEqual(await rightsOf("mert", ada), { ...ALL_RIGHTS, manage: false });
  assert.deepEqual(
    (await readLinks(store.db)).map(({ from, to }) => [from, to]).sort(),
    [
      [ada, main],
      [main, ada],
    ].sort(),
  );
  assert.equal(await holderOf(store.db, ada, BOT_CHAT), "owner");
  assert.ok((await aloneUntil(store.db, ada, "owner")) >= topicAt);
  assert.equal(await aloneUntil(store.db, ada, "mert"), 0);
});

test("a company of one gets every Bot, a Bot taken away stays away, and a second account ends it", async () => {
  await testPerson(store.db, "owner", { owner: true });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const main = botIdOf(hub, "default");
  const ada = botIdOf(hub, "ada");
  assert.deepEqual(await rightsOf("owner", main), ALL_RIGHTS);
  await write("owner", ada, NO_RIGHTS);
  await grantSoleOwner(store.db);
  assert.deepEqual(await rightsOf("owner", ada), NO_RIGHTS);

  await testPerson(store.db, "mert");
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  const bora = botIdOf(hub, "bora");
  assert.deepEqual(await rightsOf("owner", bora), NO_RIGHTS);
  assert.deepEqual(await rightsOf("mert", main), NO_RIGHTS);
  await grantMaker(store.db, owner, { userId: "owner", botId: bora });
  assert.deepEqual(await rightsOf("owner", bora), ALL_RIGHTS);
});

test("an edit over a newer one is refused, and an undo puts back only its own grant", async () => {
  await testPerson(store.db, "owner", { owner: true });
  await testPerson(store.db, "mert");
  await testPerson(store.db, "ece");
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  const talk = { ...NO_RIGHTS, message: true };
  await write("mert", ada, talk, NO_RIGHTS);
  await write("ece", ada, talk, NO_RIGHTS);
  await assert.rejects(write("mert", ada, ALL_RIGHTS, NO_RIGHTS), AccessConflict);
  assert.deepEqual(await rightsOf("mert", ada), talk);

  let heard = 0;
  const stop = followAccess(store.db, () => (heard += 1));
  const [ece, mert] = (await listAudit(store.db, { limit: 2 })).entries;
  assert.ok(ece?.subject === "botAccess" && mert?.subject === "botAccess");
  assert.deepEqual([ece.person, mert.person], ["ece", "mert"]);
  assert.deepEqual([mert.before, mert.after], [NO_RIGHTS, talk]);
  assert.deepEqual(await undo(mert.id), { subject: "botAccess" });
  assert.deepEqual(await rightsOf("mert", ada), NO_RIGHTS);
  assert.deepEqual(await rightsOf("ece", ada), talk);
  await assert.rejects(undo(mert.id), NotUndoable);
  stop();
  assert.equal(heard, 0, "whoever commits the change tells the followers");
});

test("one undo gives back what a restore closed, except what an owner decided since", async () => {
  await testPerson(store.db, "owner", { owner: true });
  await testPerson(store.db, "mert");
  await testPerson(store.db, "ece");
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  const [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  await write("owner", ada, ALL_RIGHTS);
  await store.db.transaction((tx) =>
    openSharedIn(tx, owner, {
      id: "topic",
      kind: "topic",
      createdBy: "owner",
      botIds: [ada],
      people: ["mert", "ece"],
    }),
  );
  await store.db.insert(appAccess).values({ app: "leads", userId: "owner" });
  const at = new Date(Date.now() + 1);
  await store.db.update(sharedConversationPerson).set({ endedAt: at });
  const people = ["owner", "mert", "ece"];
  await store.db.insert(auditEntry).values({
    id: "closed",
    at,
    actorKind: "system",
    subject: "restoredAccess",
    subjectId: "company",
    before: {
      grants: ["mert", "ece"].map((userId) => ({ userId, botId: ada, rights: ALL_RIGHTS })),
      permissions: [{ userId: "mert", permissions: { ...NO_PERMISSIONS, files: true } }],
      primaries: [{ userId: "mert", botId: ada }],
      links: [{ from: ada, to: bora }],
      parts: people.map((userId) => ({ conversation: "topic", userId })),
      apps: [{ app: "leads", everyone: false, people: ["mert"] }],
    },
    after: null,
  });
  // An owner settled one of them by hand first.
  const talk = { ...NO_RIGHTS, message: true };
  await write("ece", ada, talk);
  await assert.rejects(undoChange(store.db, { kind: "bot", id: ada }, "closed"));
  assert.deepEqual(await undo("closed"), { subject: "restoredAccess" });
  assert.deepEqual(await rightsOf("mert", ada), ALL_RIGHTS);
  assert.deepEqual(await rightsOf("ece", ada), talk);
  assert.equal((await permissionsOf(store.db, "mert")).files, true);
  assert.deepEqual(await readLinks(store.db), [{ from: ada, to: bora }]);
  assert.deepEqual(await store.db.select().from(appReader), [{ app: "leads", userId: "mert" }]);
  const readers = (await readSharedOne(store.db, "topic"))?.people.map(({ id }) => id);
  assert.deepEqual(readers, ["mert", "owner"]);
  const [latest] = (await listAudit(store.db, { limit: 1 })).entries;
  assert.ok(latest?.subject === "restoredAccess" && latest.people === 2 && !latest.undoable);
});

test("a link is one direction between two Bots, stays apart from the chart and is undone alone", async () => {
  const session = await testPerson(store.db, "owner", { owner: true });
  const mert = await testPerson(store.db, "mert");
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  const [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  const context = { db: store.db, hermes: async () => hub, session } as unknown as Context;
  const asOwner = { context };
  const link = { from: ada, to: bora, allowed: true, expected: false };
  const { links } = await call(botAccessRouter.setLink, link, asOwner);
  assert.deepEqual(links, [{ from: ada, to: bora }]);
  await assert.rejects(call(botAccessRouter.setLink, link, asOwner), { code: "CONFLICT" });
  for (const to of [ada, `b~${"f".repeat(32)}`])
    await assert.rejects(call(botAccessRouter.setLink, { ...link, to }, asOwner));

  const [entry] = (await listAudit(store.db, { limit: 1 })).entries;
  assert.ok(entry?.subject === "botLink" && entry.allowed);
  await testGrant(store.db, "owner", ada, "message");
  const bot = { profile: ada, person: session.user };
  const asBot = { context: { ...context, session: null, bot } as Context };
  const off = { ...link, allowed: false, expected: true };
  await assert.rejects(call(botAccessRouter.setLink, off, asBot));
  await assert.rejects(undoChange(store.db, { kind: "bot", id: ada }, entry.id));
  const asMember = { context: { ...context, session: mert } as Context };
  await assert.rejects(call(botAccessRouter.state, undefined, asMember), { code: "FORBIDDEN" });
  assert.equal((await readLinks(store.db)).length, 1);
  assert.deepEqual(await undo(entry.id), { subject: "botLink" });
  assert.deepEqual(await readLinks(store.db), []);
});

test("a reader of a Bot's messaging conversations needs a right on it and stops being one with the last", async () => {
  await testPerson(store.db, "owner", { owner: true });
  await testPerson(store.db, "mert");
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const target = { userId: "mert", botId: botIdOf(hub, "ada") };
  const letRead = (allowed: boolean) =>
    store.db.transaction((tx) => writeReaderIn(tx, owner, target, allowed));
  await assert.rejects(letRead(true), AccessTargetNotFound);
  assert.equal(await mayReadChannels(store.db, { ...target, userId: "owner" }), true);

  await write("mert", target.botId, { ...NO_RIGHTS, message: true });
  assert.equal(await mayReadChannels(store.db, target), false, "a right alone lets nobody read");
  await letRead(true);
  assert.equal(await mayReadChannels(store.db, target), true);
  const [entry] = (await listAudit(store.db, { limit: 1 })).entries;
  assert.ok(entry?.subject === "channelReader" && entry.allowed);
  await undo(entry.id);
  assert.equal(await mayReadChannels(store.db, target), false);
  await letRead(true);
  await write("mert", target.botId, NO_RIGHTS);
  await write("mert", target.botId, ALL_RIGHTS);
  assert.equal(await mayReadChannels(store.db, target), false, "a right given back brings nothing");
});

test("the Bots of a company of one may write to each other from the start", async () => {
  await testPerson(store.db, "owner", { owner: true });
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  assert.equal((await readLinks(store.db)).length, 6);
  const { entries } = await listAudit(store.db, { limit: 20 });
  assert.ok(entries.every(({ subject }) => subject === "botAccess"));
});
