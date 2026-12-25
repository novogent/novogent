import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { endKey } from "@novogent/memory";

import { listAudit } from "../company/audit";
import { endedFrom, endedIn } from "./ends";
import {
  MemoryChangeNotUndoable,
  memoryChangesSince,
  memoryOfEntry,
  readerOf,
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

  const changes = await recentMemoryWrites(store.db, "company", 10, null);
  assert.equal(changes.length, 3);
  assert.equal(changes[0]?.after, "Invoices go out on Fridays.");
  assert.equal(changes[0]?.undoable, true);
  assert.equal(changes[1]?.undone, true);
  assert.equal(changes[2]?.actor.id, bot.id);
  assert.equal(changes[2]?.actor.name, bot.id);
  assert.equal((await memoryOfEntry(store.db, edited, null))?.memory, "company");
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
  const changes = await recentMemoryWrites(store.db, "person:a_b", 10, null);
  assert.deepEqual(
    changes.map((change) => [change.before, change.after]),
    [
      [null, "Ada drafts the newsletter."],
      ["Ada drafts the newsletter.", null],
    ],
  );
});

test("a fact's last day moves with an edit, ends it, and comes back with an undo", async () => {
  const past = { until: "2020-01-05", guessed: false, asks: false };
  await recordMemoryWrite(
    store.db,
    bot,
    { memory: "company", before: null, after: fact("c1", "Closed until 5 January.") },
    { end: past },
  );
  assert.deepEqual([...(await endedFrom(store.db)())], [endKey("company", "c1")]);
  await recordMemoryWrite(store.db, person, {
    memory: "company",
    before: fact("c1", "Closed until 5 January."),
    after: fact("c2", "The shop is closed until 5 January."),
  });
  assert.deepEqual(await endedIn(store.db, "company", 10), ["c2"], "the day went to the new id");

  const same = fact("c2", "The shop is closed until 5 January.");
  const kept = await recordMemoryWrite(
    store.db,
    person,
    { memory: "company", before: same, after: same },
    { end: null },
  );
  assert.deepEqual(await endedIn(store.db, "company", 10), [], "brought back");
  assert.equal((await recentMemoryWrites(store.db, "company", 1, null))[0]?.dated, true);
  const memory = fakeMemory();
  await undoMemoryWrite(store.db, memory, person, kept);
  assert.deepEqual(memory.calls, [], "the fact itself was never touched");
  assert.deepEqual(await endedIn(store.db, "company", 10), ["c2"]);
});

test("a health fact a Bot dated stays in use after its last day", async () => {
  await recordMemoryWrite(
    store.db,
    bot,
    { memory: "company", before: null, after: fact("c1", "Ayla takes insulin this month.") },
    { end: { until: "2020-01-31", guessed: true, asks: true } },
  );
  assert.equal((await endedFrom(store.db)()).size, 0);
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
  assert.equal((await memoryOfEntry(store.db, local, null))?.memory, key);
  assert.equal((await memoryOfEntry(store.db, shared, null))?.memory, "company");
  assert.deepEqual(
    (await recentMemoryWrites(store.db, key, 10, null)).map((entry) => entry.id),
    [local],
  );
});

test("once several people have accounts, a change about one of them is listed to them alone", async () => {
  const start = Date.now() - 1000;
  const key = `bot:${bot.id}`;
  const about = await recordMemoryWrite(store.db, bot, {
    memory: key,
    before: null,
    after: { id: "e1", text: "Ece is leaving.", observer: key, observed: "person-u2" },
  });
  await recordMemoryWrite(store.db, bot, {
    memory: key,
    before: null,
    after: fact("s1", "Shared."),
  });
  assert.equal(await readerOf(store.db, "u1"), null, "one person reads all of it");
  await store.db.insert(user).values({ id: "u2", name: "Ece", email: "ece@example.test" });
  const owner = await readerOf(store.db, "u1");
  const ece = await readerOf(store.db, "u2");
  assert.equal(await memoryOfEntry(store.db, about, owner), null);
  assert.deepEqual(await memoryOfEntry(store.db, about, ece), {
    memory: key,
    observed: "person-u2",
  });
  assert.equal((await recentMemoryWrites(store.db, key, 10, owner)).length, 1);
  assert.equal((await recentMemoryWrites(store.db, key, 10, ece)).length, 2);
  assert.equal((await memoryChangesSince(store.db, null, start, owner)).today, 1);
});

test("today's memory changes count only the memories the viewer may open", async () => {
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

  const other = await memoryChangesSince(store.db, ["company", "person:u2"], start, null);
  assert.equal(other.today, 1);
  assert.equal(other.latest?.after, "Invoices go out on Fridays.");
  const own = await memoryChangesSince(store.db, ["company", "person:u1"], start, null);
  assert.equal(own.today, 2);
  assert.equal(own.latest?.after, "Deniz prefers mornings.");
  const owner = await memoryChangesSince(store.db, null, start, null);
  assert.equal(owner.today, 2);
  assert.equal((await memoryChangesSince(store.db, [], start, null)).today, 0);
});
