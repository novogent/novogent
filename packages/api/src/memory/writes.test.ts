import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import { listAudit } from "../company/audit";
import {
  MemoryChangeNotUndoable,
  memoryChangesSince,
  memoryOfEntry,
  recentMemoryWrites,
  recordMemoryWrite,
  undoMemoryWrite,
} from "./writes";

let store: TestDatabase;
beforeEach(async () => {
  store = createTestDatabase();
  await store.db.insert(user).values({ id: "u1", name: "Deniz", email: "deniz@example.test" });
});
afterEach(() => store.close());

const person = { kind: "person" as const, id: "u1" };
const bot = { kind: "bot" as const, id: `b~${"a".repeat(32)}` };
const fact = (id: string, text: string) => ({ id, text, observer: "company", observed: "company" });

/** The memory service as an undo reaches it, keeping what it was asked to do. */
function fakeMemory() {
  const calls: string[] = [];
  let made = 0;
  return {
    calls,
    removeFact: async (id: string) => void calls.push(`remove ${id}`),
    restore: async (_observer: string, _observed: string, text: string) => {
      calls.push(`restore ${text}`);
      return { id: `r${++made}` };
    },
  };
}

test("an edit is undone to the text it replaced, and only a fact's latest change can be", async () => {
  const saved = await recordMemoryWrite(store.db, bot, {
    memory: "company",
    before: null,
    after: fact("c1", "Invoices go out on Fridays."),
  });
  const edited = await recordMemoryWrite(store.db, person, {
    memory: "company",
    before: fact("c1", "Invoices go out on Fridays."),
    after: fact("c2", "Invoices go out on Mondays."),
  });
  const memory = fakeMemory();

  await assert.rejects(undoMemoryWrite(store.db, memory, person, saved), MemoryChangeNotUndoable);
  assert.deepEqual(await undoMemoryWrite(store.db, memory, person, edited), { memory: "company" });
  assert.deepEqual(memory.calls, ["remove c2", "restore Invoices go out on Fridays."]);

  const changes = await recentMemoryWrites(store.db, "company", 10);
  assert.equal(changes.length, 3);
  assert.equal(changes[0]?.after, "Invoices go out on Fridays.");
  assert.equal(changes[0]?.undoable, true);
  assert.equal(changes[1]?.undone, true);
  assert.equal(changes[2]?.actor.id, bot.id);
  assert.equal(changes[2]?.actor.name, bot.id);
  assert.equal(await memoryOfEntry(store.db, edited), "company");
  // The company's own audit list keeps to its records; memory has its own history.
  assert.deepEqual((await listAudit(store.db, { limit: 10 })).entries, []);
});

test("a forgotten fact comes back, and a memory's history holds none of another's", async () => {
  const forgotten = await recordMemoryWrite(store.db, bot, {
    memory: "person:a_b",
    before: fact("f1", "Ada drafts the newsletter."),
    after: null,
  });
  await recordMemoryWrite(store.db, bot, {
    memory: "person:axb",
    before: null,
    after: fact("g1", "Another person's fact."),
  });
  const memory = fakeMemory();

  await undoMemoryWrite(store.db, memory, person, forgotten);
  assert.deepEqual(memory.calls, ["restore Ada drafts the newsletter."]);
  const changes = await recentMemoryWrites(store.db, "person:a_b", 10);
  assert.deepEqual(
    changes.map((change) => [change.before, change.after]),
    [
      [null, "Ada drafts the newsletter."],
      ["Ada drafts the newsletter.", null],
    ],
  );
});

test("the same fact ID in another workspace cannot join a Bot's audit history", async () => {
  const key = `bot:${bot.id}`;
  const local = await recordMemoryWrite(store.db, bot, {
    memory: key,
    before: null,
    after: fact("shared", "A private note"),
  });
  const shared = await recordMemoryWrite(store.db, bot, {
    memory: "company",
    before: null,
    after: fact("shared", "A company note"),
  });
  assert.equal(await memoryOfEntry(store.db, local), key);
  assert.equal(await memoryOfEntry(store.db, shared), "company");
  assert.deepEqual(
    (await recentMemoryWrites(store.db, key, 10)).map((entry) => entry.id),
    [local],
  );
});

test("today's memory changes count what the viewer may see: another person's own memory only for the owner", async () => {
  const start = Date.now() - 1000;
  await recordMemoryWrite(store.db, bot, {
    memory: "company",
    before: null,
    after: fact("c1", "Invoices go out on Fridays."),
  });
  await recordMemoryWrite(store.db, person, {
    memory: "person:u1",
    before: null,
    after: fact("p1", "Deniz prefers mornings."),
  });

  const other = await memoryChangesSince(store.db, { id: "u2", superadmin: false }, start);
  assert.equal(other.today, 1);
  assert.equal(other.latest?.after, "Invoices go out on Fridays.");
  const own = await memoryChangesSince(store.db, { id: "u1", superadmin: false }, start);
  assert.equal(own.today, 2);
  assert.equal(own.latest?.after, "Deniz prefers mornings.");
  const owner = await memoryChangesSince(store.db, { id: "u3", superadmin: true }, start);
  assert.equal(owner.today, 2);
  assert.equal((await memoryChangesSince(store.db, null, Date.now() + 60_000)).today, 0);
});
