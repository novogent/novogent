import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { titleHas } from "../company/filing";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { snippetParts } from "../company/snippets";
import type { Context } from "../context";
import { appRouter } from "./index";
import { chatPassages, foundWords } from "./roster";

// The roster procedures with the context the server builds per request: a caller without a session
// and an input out of bounds are refused before Hermes is reached; a search passage reads as pieces.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

let store: TestDatabase;

beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

function context(session: Session | null): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () => Promise.reject(new Error("Hermes must not be reached by a refused call")),
  };
}

/** The installation's first account, signed up through better-auth's handler. */
async function owner(): Promise<Session> {
  const auth = createAuth(env, store.db);
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.CORS_ORIGIN },
      body: JSON.stringify({
        name: "Test owner",
        email: `owner-${randomBytes(6).toString("hex")}@example.test`,
        password: randomBytes(18).toString("base64url"),
      }),
    }),
  );
  assert.equal(response.status, 200);
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.ok(session);
  return session;
}

const refused = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

test("the roster refuses a caller without a session before it reaches Hermes", async () => {
  const signedOut = { context: context(null) };
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const ada = botIdOf(hub, "ada");
  await assert.rejects(
    call(appRouter.roster.search, { query: "invoice" }, signedOut),
    refused("UNAUTHORIZED"),
  );
  await assert.rejects(
    call(appRouter.roster.refresh, undefined, signedOut),
    refused("UNAUTHORIZED"),
  );
  await assert.rejects(
    call(appRouter.roster.sections.file, { botIds: [ada], sectionId: null }, signedOut),
    refused("UNAUTHORIZED"),
  );
});

test("inputs out of bounds are refused before Hermes is reached", async () => {
  const signedIn = { context: context(await owner()) };
  await assert.rejects(
    call(appRouter.roster.search, { query: "x" }, signedIn),
    refused("BAD_REQUEST"),
  );
  await assert.rejects(
    call(appRouter.roster.sections.create, { name: "   ", botIds: [] }, signedIn),
    refused("BAD_REQUEST"),
  );
  await assert.rejects(
    call(appRouter.roster.sections.file, { botIds: ["Not A Bot"], sectionId: null }, signedIn),
    refused("BAD_REQUEST"),
  );
  await assert.rejects(
    call(appRouter.roster.sections.file, { botIds: ["ada"], sectionId: null }, signedIn),
    refused("BAD_REQUEST"),
  );
  await assert.rejects(
    call(appRouter.roster.sections.rename, { id: "a section", name: "Clients" }, signedIn),
    refused("BAD_REQUEST"),
  );
});

test("a topic's title is found by its words in any order, case and accent", () => {
  assert.ok(titleHas("İzin planı", "izin"));
  assert.ok(titleHas("Işık ve ŞEMA", "sema  isik"));
  assert.ok(!titleHas("İzin planı", "izin bütçe"));
});

test("a found message says who wrote it without its stored name label", () => {
  const found = (snippet: string, name: string | null, ids: string[] = []) => {
    const writer = { name, ids };
    const reader = { id: "u1", name: "Ada Lin" };
    const { from, parts } = foundWords({ role: "user", snippet, writer }, reader);
    return [from, parts.map((part) => part.text).join("")];
  };
  const ada = "Ada Lin";
  assert.deepEqual(found("[Ada Lin] write the >>>report<<<", ada), ["you", "write the report"]);
  assert.deepEqual(found("[>>>Ada<<< Lin] hello", ada), ["you", "hello"]);
  assert.deepEqual(found("[Bo] write the >>>report<<<", "Bo"), ["unknown", "Bo: write the report"]);
  assert.deepEqual(found("...the >>>report<<<", ada), ["you", "…the report"]);
  assert.deepEqual(
    found("...the >>>report<<<", "Bo"),
    ["unknown", "Bo: …the report"],
    "a passage cut off from its label is still its writer's",
  );
  assert.deepEqual(
    found("[Ada Lin] a >>>report<<<", ada, ["person:u2"])[0],
    "unknown",
    "two people of one name are told apart by their submissions",
  );
  assert.equal(found("[Ada] a >>>report<<<", "Ada", ["person:u1"])[0], "you");
  assert.equal(found("a >>>report<<< came back", null)[0], "unknown");
});

test("a chat answers with its three newest passages, whatever else was found", () => {
  const passage = (botId: string, at: number) => ({
    botId,
    topic: null,
    from: "you" as const,
    parts: [],
    at,
  });
  const found = chatPassages([1, 2, 3, 4].map((at) => passage("a", at)).concat(passage("b", 0)));
  assert.deepEqual(
    found.map(({ botId, at }) => [botId, at]),
    [
      ["a", 4],
      ["a", 3],
      ["a", 2],
      ["b", 0],
    ],
  );
});

test("a search passage reads as pieces, the searched words marked and Hermes's edges tidied", () => {
  assert.deepEqual(snippetParts("...the >>>pine<<<apple   and\nmore >>>pine<<< ..."), [
    { text: "…the ", match: false },
    { text: "pine", match: true },
    { text: "apple and more ", match: false },
    { text: "pine", match: true },
    { text: "…", match: false },
  ]);
  assert.deepEqual(
    snippetParts(
      "Here is the >>>list<<< @file:`bots/b/uploads/notes (1).txt` --- Attached Context --- the file",
    ).map((part) => part.text),
    ["Here is the ", "list", " notes (1).txt"],
    "what Hermes adds for the Bot stays out",
  );
  assert.deepEqual(snippetParts("no marks here"), [{ text: "no marks here", match: false }]);
  assert.deepEqual(snippetParts(">>>open only"), [{ text: "open only", match: false }]);
});
