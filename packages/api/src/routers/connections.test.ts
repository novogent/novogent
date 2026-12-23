import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";

// A connection's sign-in returns its code to a page of this installation; a return origin the
// server does not serve is refused before anything reaches Hermes or changes the Bot. A connection
// Novogent offers by name is added at its address the way Hermes 1.0.7 adds one
// (`POST /api/mcp/servers`).

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

const missingBotId = `b~${"0".repeat(32)}`;
let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

function context(session: Session): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [env.CORS_ORIGIN],
    hermes: () => Promise.reject(new Error("Hermes must not be reached by a refused sign-in")),
  };
}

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

test("a sign-in that would return to another site is refused before Hermes is reached", async () => {
  const session = await owner();
  for (const returnOrigin of ["https://elsewhere.example", "http://localhost:5799"]) {
    await assert.rejects(
      call(
        appRouter.connections.connect,
        { botId: missingBotId, connection: "linear", returnOrigin },
        { context: context(session) },
      ),
      (error: unknown) => error instanceof ORPCError && error.code === "BAD_REQUEST",
    );
  }
});

test("the installation's own origin passes the check and goes on to Hermes", async () => {
  const session = await owner();
  await assert.rejects(
    call(
      appRouter.connections.connect,
      { botId: missingBotId, connection: "linear", returnOrigin: env.CORS_ORIGIN },
      { context: context(session) },
    ),
    /Hermes must not be reached/,
  );
});

/** A Hermes API host with no connections on the Bot yet; `posted` records every server added. */
async function connectionsHub(reload: () => Promise<unknown> = async () => ({})) {
  const posted: unknown[] = [];
  const api = {
    request: async <T>(
      method: string,
      path: string,
      request: { body?: Record<string, unknown>; schema: { parse: (value: unknown) => T } },
    ) => {
      if (method === "GET" && path === "/api/mcp/servers")
        return request.schema.parse({ servers: [] });
      if (method === "POST" && path === "/api/mcp/servers") {
        posted.push(request.body);
        return request.schema.parse({ ...request.body, enabled: true });
      }
      throw new Error(`unexpected ${method} ${path}`);
    },
  };
  const bot = { profile: "ada", call: reload };
  const hub = { api, bot: () => bot } as unknown as HermesHub;
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  return { hub, posted, botId: botIdOf(hub, "ada") };
}

test("a saved connection returns during discovery and later changes share a fresh reload", async () => {
  const session = await owner();
  let calls = 0;
  const blocked = Promise.withResolvers<void>();
  const { hub, posted, botId } = await connectionsHub(async () => {
    calls++;
    if (calls === 1) {
      await blocked.promise;
      throw new Error("Discovery failed");
    }
  });
  const add = (name: string) =>
    call(
      appRouter.connections.addByAddress,
      { botId, name, url: "http://localhost:9/mcp", signIn: "none", returnOrigin: env.CORS_ORIGIN },
      { context: { ...context(session), hermes: () => Promise.resolve(hub) } },
    );

  try {
    const saved = await Promise.race([
      Promise.all([add("first"), add("second"), add("third")]),
      new Promise<null>((resolve) => setImmediate(() => resolve(null))),
    ]);
    assert.equal(posted.length, 3);
    assert.deepEqual(
      saved,
      Array.from({ length: 3 }, () => ({ state: "connected" })),
    );
    assert.equal(calls, 1);
  } finally {
    blocked.resolve();
  }
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 2);
  await add("fourth");
  assert.equal(calls, 3);
});

test("a connection Novogent offers is added to the Bot at its maker's address", async () => {
  const session = await owner();
  const { hub, posted, botId } = await connectionsHub();
  const result = await call(
    appRouter.connections.connect,
    { botId, connection: "context7", returnOrigin: env.CORS_ORIGIN },
    { context: { ...context(session), hermes: () => Promise.resolve(hub) } },
  );
  assert.deepEqual(result, { state: "connected" });
  assert.deepEqual(posted, [
    { name: "context7", url: "https://mcp.context7.com/mcp", auth: "none", profile: "ada" },
  ]);
});

test("a Bot's call adds an open connection but starts no browser sign-in, even naming a return origin", async () => {
  const session = await owner();
  const { hub, posted, botId } = await connectionsHub();
  const bots: Context = {
    ...context(session),
    session: null,
    bot: { profile: botId, person: session.user },
    hermes: () => Promise.resolve(hub),
  };
  const open = await call(
    appRouter.connections.connect,
    { botId, connection: "context7" },
    { context: bots },
  );
  assert.deepEqual(open, { state: "connected" });
  await assert.rejects(
    call(
      appRouter.connections.connect,
      { botId, connection: "linear", returnOrigin: env.CORS_ORIGIN },
      { context: bots },
    ),
    (error: unknown) =>
      error instanceof ORPCError &&
      error.code === "BAD_REQUEST" &&
      error.message.includes(`/bots/${botId}/connections`),
  );
  assert.deepEqual(
    posted.map((server) => (server as { name: string }).name),
    ["context7"],
  );
});

test("a Bot gets the tools an owner chose, and an unknown connection changes nothing", async () => {
  const session = await owner();
  let filter: unknown = { exclude: ["delete_*"] };
  const api = {
    request: async <T>(
      method: string,
      path: string,
      { body, schema }: { body?: Record<string, unknown>; schema: { parse: (v: unknown) => T } },
    ) => {
      if (method === "GET")
        return schema.parse({
          servers: [{ name: "notes", url: "http://localhost:9/mcp", enabled: true, tools: filter }],
        });
      if (path.endsWith("/test"))
        return schema.parse({
          ok: true,
          tools: ["read", "write", "delete_note"].map((name) => ({ name })),
        });
      assert.equal(`${method} ${path}`, "PUT /api/mcp/servers/notes/tools");
      const { profile, ...saved } = body ?? {};
      assert.equal(profile, "ada");
      filter = saved;
      return schema.parse({ ok: true });
    },
  };
  const bot = { profile: "ada", call: async () => ({}) };
  const hub = { api, bot: () => bot } as unknown as HermesHub;
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const options = { context: { ...context(session), hermes: () => Promise.resolve(hub) } };
  const notes = { botId: botIdOf(hub, "ada"), connection: "notes" };
  const given = async () => {
    const { tools, later } = await call(appRouter.connections.tools, notes, options);
    return { on: tools.flatMap((tool) => (tool.on ? tool.name : [])), later };
  };
  const set = (choice: { on: string[]; off: string[]; later: boolean }, connection = "notes") =>
    call(appRouter.connections.setTools, { ...notes, connection, ...choice }, options);

  assert.deepEqual(await given(), { on: ["read", "write"], later: true });
  await set({ on: ["read"], off: ["write", "delete_note"], later: true });
  assert.deepEqual(filter, { exclude: ["delete_*", "write"] }, "a pattern stays");
  await set({ on: ["read"], off: ["write", "delete_note"], later: false });
  assert.deepEqual(filter, { include: ["read"] });
  assert.deepEqual(await given(), { on: ["read"], later: false });
  await set({ on: ["read", "write", "delete_note"], off: [], later: true });
  assert.deepEqual(filter, {}, "every tool, later ones too, is no filter");

  await assert.rejects(set({ on: [], off: ["read"], later: false }, "gone"), {
    code: "NOT_FOUND",
  });
  assert.deepEqual(filter, {});
});

test("a connection Novogent does not offer is refused and nothing is added", async () => {
  const session = await owner();
  const { hub, posted, botId } = await connectionsHub();
  const result = await call(
    appRouter.connections.connect,
    { botId, connection: "unlisted-server", returnOrigin: env.CORS_ORIGIN },
    { context: { ...context(session), hermes: () => Promise.resolve(hub) } },
  );
  assert.deepEqual(result, { state: "failed", reason: "not_allowed" });
  await assert.rejects(
    call(
      appRouter.connections.connect,
      { botId: missingBotId, connection: "context7" },
      { context: { ...context(session), hermes: () => Promise.resolve(hub) } },
    ),
    (error: unknown) => error instanceof ORPCError && error.code === "NOT_FOUND",
  );
  assert.deepEqual(posted, []);
});
