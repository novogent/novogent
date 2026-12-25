import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { memoryTrace } from "@novogent/db/schema/memory-notes";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { testAccess } from "../access/access.fixtures";
import { factsOfNotes, readReplyNotes } from "./traces";
import { factNow, recordMemoryWrite, writesNow } from "./writes";

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  // `testAccess` answers for the person "tester".
  for (const id of ["tester", "ece"])
    await store.db.insert(user).values({ id, name: id, email: `${id}@example.test` });
});
afterEach(() => store.close());

const ADA = `b~${"a".repeat(32)}`;
const bot = { kind: "bot" as const, id: ADA };
const fact = (id: string, text: string) => ({ id, text, observer: "company", observed: "company" });

test("a colleague in the group is told neither of a private fact nor that there was one", async () => {
  const memory = "group:r1";
  await store.db.insert(memoryTrace).values([
    {
      id: "both",
      kind: "used",
      botId: ADA,
      room: "r1",
      facts: [
        { id: "f1", memory, observed: "group-r1" },
        { id: "f2", memory, observed: "person-ece" },
        { id: "f3", memory: `bot:${ADA}`, observed: `bot-b_t${"a".repeat(32)}` },
      ],
      at: new Date(1000),
    },
    {
      id: "private",
      kind: "used",
      botId: ADA,
      room: "r1",
      facts: [{ id: "f2", memory, observed: "person-ece" }],
      at: new Date(2000),
    },
  ]);
  const member = testAccess([ADA]);
  assert.deepEqual(await readReplyNotes(store.db, member, { room: "r1" }, 0), [
    { kind: "used", id: "both", botId: ADA, at: 1000, count: 1 },
  ]);
  const notes = ["both", "private"];
  assert.deepEqual(await factsOfNotes(store.db, member, notes, async () => true), [
    { note: "both", id: "f1", memory },
  ]);
  const left = await factsOfNotes(store.db, member, notes, async (room) => room !== "r1");
  assert.deepEqual(left, [], "whoever left the group opens none of its facts");
  assert.deepEqual(await readReplyNotes(store.db, member, { room: "r2" }, 0), []);
});

test("a change under a reply follows its fact, and keeps no words of one that was forgotten", async () => {
  const saved = await recordMemoryWrite(store.db, bot, {
    memory: "company",
    before: null,
    after: fact("c1", "Invoices go out on the 5th."),
  });
  const now = async () => (await writesNow(store.db, [saved])).get(saved);
  assert.equal((await now())?.state, "latest");
  await recordMemoryWrite(store.db, bot, {
    memory: "company",
    before: fact("c1", "Invoices go out on the 5th."),
    after: fact("c2", "Invoices go out on the 6th."),
  });
  assert.deepEqual(
    [(await now())?.state, (await now())?.text],
    ["changed", "Invoices go out on the 6th."],
  );
  assert.equal((await factNow(store.db, "company", "c1"))?.id, "c2");
  await recordMemoryWrite(store.db, bot, {
    memory: "company",
    before: fact("c2", "Invoices go out on the 6th."),
    after: null,
  });
  assert.deepEqual([(await now())?.state, (await now())?.text], ["forgotten", null]);
  assert.equal(await factNow(store.db, "company", "c1"), null);
});
