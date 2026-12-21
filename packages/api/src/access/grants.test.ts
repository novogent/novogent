import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import {
  AccessConflict,
  ALL_RIGHTS,
  followAccess,
  grantMaker,
  grantSoleOwner,
  NO_RIGHTS,
  readAccess,
  writeAccessIn,
  type BotRights,
} from "@novogent/auth/bot-access";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { listAudit, NotUndoable, undoChange } from "../company/audit";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { testPerson } from "./access.fixtures";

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
