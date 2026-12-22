import { testConversation } from "../access/access.fixtures";
import { botIdOf } from "../company/identity";
import { HermesHub } from "@novogent/hermes";
import { bindTestProfiles } from "../company/identity.fixtures";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "../context";
import { appRouter } from "./index";

// Pins are Novogent's records beside Hermes's chat: a signed-in person pins and unpins a message
// in a conversation of theirs, and a caller without a session is refused before the table is reached.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

let store: TestDatabase;
let ada: string;
let bora: string;
beforeEach(async () => {
  store = createTestDatabase();
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  ada = botIdOf(hub, "ada");
  bora = botIdOf(hub, "bora");
});
afterEach(() => store.close());

function context(session: Session | null): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () => Promise.reject(new Error("Pins never reach Hermes")),
  };
}

async function signedIn(): Promise<Session> {
  const auth = createAuth(env, store.db);
  const email = `owner-${randomBytes(6).toString("hex")}@example.test`;
  const password = randomBytes(18).toString("base64url");
  await auth.api.signUpEmail({ body: { name: "Owner", email, password } });
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.ok(session);
  return session;
}

test("a person pins a message once in their own chat, and unpinning removes it", async () => {
  const { pins } = appRouter;
  const session = await signedIn();
  await testConversation(store.db, session.user.id, ada, "20261204_101500_abc123");
  const ctx = { context: context(session) };
  const message = {
    botId: ada,
    rowId: 7,
    role: "assistant",
    text: "The report is ready.",
    at: 1,
  } as const;
  await assert.rejects(
    call(pins.add, { ...message, botId: "b~" + "0".repeat(32) }, ctx),
    (error) => error instanceof ORPCError && error.code === "NOT_FOUND",
  );
  await call(pins.add, message, ctx);
  await call(pins.add, { ...message, text: "A second pin of the same row" }, ctx);
  const listed = await call(pins.list, { botId: ada }, ctx);
  assert.equal(listed.length, 1);
  assert.equal(listed[0]?.text, "The report is ready.", "the first pin of a row stays");
  assert.equal(listed[0]?.pinnedBy, "Owner");
  assert.deepEqual(await call(pins.list, { botId: bora }, ctx), [], "pins belong to one Bot");

  // A topic is a chat of its own: its pins are listed there, never in the Bot Chat.
  await call(pins.add, { ...message, rowId: 9, topic: "20261204_101500_abc123" }, ctx);
  await call(pins.remove, { botId: ada, rowId: 9 }, ctx);
  const inTopic = await call(pins.list, { botId: ada, topic: "20261204_101500_abc123" }, ctx);
  assert.deepEqual(
    inTopic.map((pin) => pin.rowId),
    [9],
  );
  assert.deepEqual(
    (await call(pins.list, { botId: ada }, ctx)).map((pin) => pin.rowId),
    [7],
    "the Bot Chat lists only its own pins",
  );

  await call(pins.remove, { botId: ada, rowId: 7 }, ctx);
  assert.deepEqual(await call(pins.list, { botId: ada }, ctx), []);
});

test("every pins procedure refuses a caller without a session", async () => {
  const { pins } = appRouter;
  const ctx = { context: context(null) };
  const unauthorized = (error: unknown) =>
    error instanceof ORPCError && error.code === "UNAUTHORIZED";
  await assert.rejects(call(pins.list, { botId: ada }, ctx), unauthorized);
  await assert.rejects(
    call(pins.add, { botId: ada, rowId: 1, role: "user", text: "x", at: null }, ctx),
    unauthorized,
  );
  await assert.rejects(call(pins.remove, { botId: ada, rowId: 1 }, ctx), unauthorized);
});
