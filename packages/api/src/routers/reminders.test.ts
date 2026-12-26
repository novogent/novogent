import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { testAccess, testConversation, testPerson } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { ReminderDesk, stillOpen } from "../company/reminders";
import type { Context } from "../context";
import { appRouter } from "./index";

const HOUR = 3_600_000;

let store: TestDatabase;
let ada: string;
beforeEach(async () => {
  store = createTestDatabase();
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
});
afterEach(() => store.close());

const as = (session: Context["session"]) => ({
  context: {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () => Promise.reject(new Error("Reminders never reach Hermes")),
  } satisfies Context,
});

const of = (chat: string, remindAt = Date.now() + HOUR) => ({
  chat,
  rowId: 7,
  role: "assistant" as const,
  text: "The offer is ready",
  remindAt,
});

const refusedAs = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

test("a reminder is its person's alone, moves on, closes and comes back", async () => {
  const { reminders } = appRouter;
  const deniz = as(await testPerson(store.db, "deniz", { on: [ada] }));
  const mert = as(await testPerson(store.db, "mert", { on: [ada] }));
  await testConversation(store.db, "deniz", ada);
  const { id } = await call(reminders.set, of(ada), deniz);
  assert.equal((await call(reminders.list, undefined, deniz)).reminders[0]?.id, id);
  assert.deepEqual((await call(reminders.list, undefined, mert)).reminders, []);

  const later = Date.now() + 2 * HOUR;
  assert.equal((await call(reminders.move, { id, remindAt: later }, deniz)).remindAt, later);
  await assert.rejects(call(reminders.done, { id, done: true }, mert), refusedAs("NOT_FOUND"));
  await call(reminders.done, { id, done: true }, deniz);
  assert.deepEqual((await call(reminders.list, undefined, deniz)).reminders, []);
  await call(reminders.done, { id, done: false }, deniz);
  assert.equal((await call(reminders.list, undefined, deniz)).reminders.length, 1);
});

test("a person whose main chat is a session of their own is reminded there, one without the right is not", async () => {
  const { reminders } = appRouter;
  await testPerson(store.db, "deniz", { on: [ada] });
  await testConversation(store.db, "deniz", ada);
  const mert = as(await testPerson(store.db, "mert", { on: [ada] }));
  await testConversation(store.db, "mert", ada, "20261225_101010_abcdef", true);
  const { id } = await call(reminders.set, of(ada), mert);
  assert.equal((await call(reminders.list, undefined, mert)).reminders[0]?.id, id);
  const ece = as(await testPerson(store.db, "ece"));
  await assert.rejects(call(reminders.set, of(ada), ece), refusedAs("NOT_FOUND"));
});

test("a chat the person is not in and a time past a month are refused", async () => {
  const { reminders } = appRouter;
  const deniz = as(await testPerson(store.db, "deniz", { on: [ada] }));
  await testConversation(store.db, "deniz", ada);
  await assert.rejects(
    call(reminders.set, of(`${ada}/20261225_101010_abcdef`), deniz),
    refusedAs("NOT_FOUND"),
  );
  await assert.rejects(
    call(reminders.set, of(ada, Date.now() + 40 * 24 * HOUR), deniz),
    refusedAs("BAD_REQUEST"),
  );
});

test("a due reminder is told once to its person, and one of a deleted topic still shows", async () => {
  await testPerson(store.db, "deniz", { on: [ada] });
  let now = Date.UTC(2026, 11, 2, 7, 0);
  const desk = new ReminderDesk(store.db, () => now);
  await desk.set("deniz", of(ada, now + HOUR));
  const told: string[] = [];
  desk.subscribe((userId) => told.push(userId));
  await desk.start();
  assert.deepEqual(told, []);
  now += HOUR;
  await desk.start();
  await desk.start();
  desk.stop();
  assert.deepEqual(told, ["deniz"]);

  const gone = `${ada}/20261225_101010_abcdef`;
  assert.equal(await stillOpen(store.db, testAccess([ada]), gone), true);
  assert.equal(await stillOpen(store.db, testAccess([]), gone), false);
});
