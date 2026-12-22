import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { session } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import { testPerson } from "../access/access.fixtures";
import { whileAllowed } from "./while-allowed";

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

/** Two events, then silence, as a chat nobody writes in. */
async function* quiet() {
  yield 1;
  yield 2;
  await new Promise((resolve) => setTimeout(resolve, 2_000));
}

test("a stream goes on while its sign-in stands and ends soon after it is gone", async () => {
  const opened = await testPerson(store.db, "deniz");
  const { id, userId, token, expiresAt, createdAt, updatedAt } = opened.session;
  await store.db.insert(session).values({ id, userId, token, expiresAt, createdAt, updatedAt });
  const stream = whileAllowed(store.db, async () => ({ session: opened }), quiet(), 10);
  assert.equal((await stream.next()).value, 1);
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal((await stream.next()).value, 2);

  await store.db.delete(session).where(eq(session.id, id));
  await assert.rejects(
    stream.next(),
    (error: unknown) => error instanceof ORPCError && error.code === "UNAUTHORIZED",
  );
});
