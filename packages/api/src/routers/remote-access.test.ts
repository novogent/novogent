import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { call, ORPCError } from "@orpc/server";

import type { Context } from "../context";
import type { AccessChangeEvent } from "../schemas/remote-access";
import { appRouter } from "./index";

// Remote access through the app: the owner reads and changes the installation's way of access,
// and the change reports its steps and its end; a server without the installer says so.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

let store: TestDatabase;
let home: string;

/** An installed Novogent run without a service, as `novogent onboard --no-service` leaves one. */
function installation(): string {
  const folder = mkdtempSync(join(tmpdir(), "novogent-remote-"));
  mkdirSync(join(folder, "versions", "v1"), { recursive: true });
  symlinkSync(join(folder, "versions", "v1"), join(folder, "current"));
  const at = "2026-12-01T00:00:00.000Z";
  writeFileSync(
    join(folder, "install.json"),
    JSON.stringify({
      schema: 1,
      version: "0.0.1",
      language: "en",
      port: 5841,
      workspace: join(folder, "workspace"),
      hermes: {
        mode: "separate",
        bin: "/usr/bin/hermes",
        agentDir: "/opt/hermes",
        home: join(folder, "hermes"),
        lockDir: join(folder, "hermes-locks"),
        version: null,
      },
      node: { source: "system", folder: "/opt/node/bin", version: "24.0.0" },
      access: { kind: "local" },
      service: "none",
      gatewayService: false,
      installedAt: at,
      updatedAt: at,
    }),
  );
  writeFileSync(join(folder, "novogent.env"), "PORT=5841\nHOST=127.0.0.1\n");
  return folder;
}

beforeEach(() => {
  store = createTestDatabase();
  home = installation();
});
afterEach(() => {
  store.close();
  rmSync(home, { recursive: true, force: true });
});

function context(session: Session | null, installation?: string): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: ["http://localhost:5841", "http://127.0.0.1:5841"],
    hermes: () => Promise.reject(new Error("Remote access never reaches Hermes")),
    ...(installation ? { installation } : {}),
  };
}

/** The installation's first account, which owns it. */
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

async function events(stream: AsyncIterable<AccessChangeEvent>): Promise<AccessChangeEvent[]> {
  const seen: AccessChangeEvent[] = [];
  for await (const event of stream) seen.push(event);
  return seen;
}

test("the owner switches an installation to an own domain and learns where it answers", async () => {
  const session = await owner();
  const status = await call(appRouter.remoteAccess.status, undefined, {
    context: context(session, home),
  });
  assert.equal(status.installed && status.kind, "local");
  const socket = join(home, "server.sock");
  assert.equal(
    status.installed && status.socket,
    process.platform === "win32" || Buffer.byteLength(socket) > 103 ? null : socket,
  );

  const seen = await events(
    await call(
      appRouter.remoteAccess.change,
      { kind: "proxy", url: "https://novogent.example.test", remote: null },
      { context: context(session, home) },
    ),
  );
  const done = seen.at(-1);
  assert.equal(done?.type, "done");
  assert.ok(done?.type === "done");
  assert.equal(done.url, "https://novogent.example.test");
  assert.equal(done.restarts, false);
  assert.match(done.proxy?.caddyfile ?? "", /novogent\.example\.test/);
  assert.match(
    readFileSync(join(home, "novogent.env"), "utf8"),
    /NOVOGENT_URL=https:\/\/novogent\.example\.test/,
  );
});

test("a malformed address ends the change unsaved, and a server without the installer says so", async () => {
  const session = await owner();
  const failed = await events(
    await call(
      appRouter.remoteAccess.change,
      { kind: "cloudflare", hostname: "not a host", overwriteDns: false },
      { context: context(session, home) },
    ),
  );
  assert.deepEqual(failed, [{ type: "failed", problem: "hostname" }]);
  // What a card sends when a Bot asks for a token beside a way of access that takes none.
  const typed = { kind: "lan", token: randomBytes(12).toString("hex") } as const;
  await assert.rejects(
    call(appRouter.remoteAccess.change, typed, { context: context(session, home) }),
    (error: unknown) => error instanceof ORPCError && error.code === "BAD_REQUEST",
  );
  assert.doesNotMatch(readFileSync(join(home, "novogent.env"), "utf8"), /NOVOGENT_URL/);

  assert.deepEqual(
    await call(appRouter.remoteAccess.status, undefined, { context: context(session) }),
    {
      installed: false,
      addresses: ["http://localhost:5841", "http://127.0.0.1:5841"],
    },
  );
  await assert.rejects(
    call(appRouter.remoteAccess.status, undefined, { context: context(null, home) }),
    (error: unknown) => error instanceof ORPCError && error.code === "UNAUTHORIZED",
  );
});
