import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { call, ORPCError } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { seenDesk } from "../company/seen";
import type { Context } from "../context";
import { MARKED_UNREAD } from "../schemas/seen";
import { appRouter } from "./index";

const ada = `b~${"a".repeat(32)}`;

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

const as = (session: Context["session"]) => ({
  context: {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () => Promise.reject(new Error("Read marks never reach Hermes")),
  } satisfies Context,
});

test("read marks only move forward, one set by hand holds until the chat is read, and each person has their own", async () => {
  const deniz = as(await testPerson(store.db, "deniz"));
  const mert = as(await testPerson(store.db, "mert"));
  const desk = seenDesk(store.db);
  const told: string[] = [];
  desk.subscribe((userId) => told.push(userId));
  const read = (at: number, met = false) =>
    call(appRouter.seen.read, { marks: [{ chat: ada, at }], met }, deniz);

  await read(5, true);
  await read(9, true);
  assert.deepEqual(await desk.all("deniz"), { [ada]: 5 }, "a known chat is not met again");
  await read(9);
  await read(7);
  assert.deepEqual(await desk.all("deniz"), { [ada]: 9 });
  await call(appRouter.seen.unread, { chat: ada }, deniz);
  assert.deepEqual(await desk.all("deniz"), { [ada]: MARKED_UNREAD });
  await read(9);
  assert.deepEqual(await desk.all("deniz"), { [ada]: 9 });

  await call(appRouter.seen.unread, { chat: `group/g-1` }, mert);
  assert.deepEqual(await desk.all("mert"), { "group/g-1": MARKED_UNREAD });
  assert.deepEqual(await desk.all("deniz"), { [ada]: 9 });
  assert.equal(told.at(-1), "mert");
});

test("a name of no conversation is refused, and so is a caller who is not signed in", async () => {
  const deniz = as(await testPerson(store.db, "deniz"));
  await assert.rejects(
    call(appRouter.seen.unread, { chat: "ada" }, deniz),
    (error) => error instanceof ORPCError && error.code === "BAD_REQUEST",
  );
  await assert.rejects(
    call(appRouter.seen.unread, { chat: ada }, as(null)),
    (error) => error instanceof ORPCError && error.code === "UNAUTHORIZED",
  );
});
