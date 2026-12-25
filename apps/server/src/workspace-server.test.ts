import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer, request } from "node:http";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { appFrameUrl, frameKeyOf } from "@novogent/api/apps/frame";
import { layoutOf, readWorkspaces, workspaceOrigin } from "@novogent/installer";
import { WebSocket } from "ws";
import { z } from "zod";

import { LIVE_SOCKET_PATH } from "@novogent/api/schemas/live-socket";
import { workspaceMakeEventSchema } from "@novogent/api/schemas/workspaces";
import { startWorkspaceServer } from "./workspace-server";

async function freePort() {
  const probe = createServer().listen(0, "127.0.0.1");
  await once(probe, "listening");
  const info = probe.address();
  assert.ok(info && typeof info === "object");
  probe.close();
  await once(probe, "close");
  return info.port;
}

function post(
  port: number,
  host: string,
  path: string,
  cookie = "",
  input: unknown = {},
  headers: Record<string, string> = {},
) {
  const result = Promise.withResolvers<{
    status: number;
    cookie: string;
    body: unknown;
    text: string;
  }>();
  const call = request(
    {
      hostname: "127.0.0.1",
      port,
      path,
      method: "POST",
      headers: {
        host,
        origin: "http://" + host,
        cookie,
        "content-type": "application/json",
        ...headers,
      },
    },
    (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk: string) => {
        body += chunk;
      });
      response.on("end", () => {
        const cookies = response.headers["set-cookie"] ?? [];
        result.resolve({
          status: response.statusCode ?? 0,
          text: body,
          body:
            body && response.headers["content-type"]?.includes("json") ? JSON.parse(body) : null,
          cookie: cookies.map((one) => one.split(";")[0]).join("; "),
        });
      });
    },
  );
  call.on("error", result.reject);
  call.end(JSON.stringify(input));
  return result.promise;
}

async function socketStatus(port: number, host: string, cookie: string) {
  const result = Promise.withResolvers<number>();
  const ws = new WebSocket(`ws://127.0.0.1:${port}${LIVE_SOCKET_PATH}`, {
    headers: { Host: host, Cookie: cookie },
    origin: "http://" + host,
  });
  ws.on("open", () => {
    result.resolve(101);
    ws.close();
  });
  ws.on("unexpected-response", (_, response) => {
    response.resume();
    result.resolve(response.statusCode ?? 0);
    ws.terminate();
  });
  ws.on("error", result.reject);
  return result.promise;
}

/** What the server answers to an upgrade of `target`, a request line no browser would write. */
function upgradeAnswer(port: number, host: string, target: string) {
  const result = Promise.withResolvers<string>();
  let answer = "";
  const socket = connect(port, "127.0.0.1", () =>
    socket.write(
      `GET ${target} HTTP/1.1\r\nHost: ${host}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n`,
    ),
  );
  socket.on("data", (chunk) => {
    answer += String(chunk);
  });
  socket.on("close", () => result.resolve(answer));
  socket.on("error", result.reject);
  return result.promise;
}

/** Sends a frame past the size the live socket takes and waits for the server to close it. */
async function malformedFrame(port: number, host: string, cookie: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}${LIVE_SOCKET_PATH}`, {
    headers: { Host: host, Cookie: cookie },
    origin: "http://" + host,
  });
  await once(ws, "open");
  ws.on("error", () => undefined);
  ws.send(Buffer.alloc(2 << 20));
  await once(ws, "close");
}

test("an installed company keeps its address, records and sessions beside a new workspace", async (t) => {
  const home = mkdtempSync(join(tmpdir(), "novogent-workspaces-"));
  const layout = layoutOf(home);
  const port = await freePort();
  const host = "localhost:" + port;
  const root = "http://" + host;
  const bin = join(home, "hermes.mjs");
  mkdirSync(join(home, "data"));
  mkdirSync(join(home, "workspace"));
  mkdirSync(layout.hermesHome);
  mkdirSync(join(layout.current, "hermes-plugin"), { recursive: true });
  // This fixture never starts a gateway. Only the two home provisioning commands may succeed.
  writeFileSync(
    bin,
    `#!/usr/bin/env node
if (!["profile list","plugins enable novogent"].includes(process.argv.slice(2).join(" "))) process.exit(1);
`,
    { mode: 0o700 },
  );
  const env = {
    NODE_ENV: "production" as const,
    PORT: port,
    BETTER_AUTH_URL: root,
    CORS_ORIGIN: root,
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    NOVOGENT_OWNER_CODE: randomBytes(10).toString("hex"),
    DATABASE_URL: "file:" + layout.database,
    HERMES_BIN: bin,
    HERMES_AGENT_DIR: home,
    HERMES_HOME: layout.hermesHome,
    HERMES_GATEWAY_LOCK_DIR: layout.hermesLocks,
    NOVOGENT_WORKSPACE: join(home, "workspace"),
    NOVOGENT_HOME: home,
    NOVOGENT_MIGRATIONS_DIR: fileURLToPath(
      new URL("../../../packages/db/src/migrations/", import.meta.url),
    ),
  };
  const signUp = (address: string, ownerCode: string) =>
    post(port, address, "/api/auth/sign-up/email", "", {
      email: "owner@example.test",
      name: "Test owner",
      password: randomBytes(20).toString("hex"),
      ownerCode,
    });
  let server = await startWorkspaceServer(env);
  t.after(async () => {
    await server.close();
    rmSync(home, { recursive: true, force: true });
  });
  const mark = join(home, "company-started");
  assert.equal(existsSync(mark), false);
  const primary = await signUp(host, env.NOVOGENT_OWNER_CODE);
  assert.equal(primary.status, 200);
  assert.ok(existsSync(mark), "the first account marks the installation as a company's");
  assert.ok(primary.cookie);
  const status = "/api-reference/access/status";
  const list = "/api-reference/workspaces/list";
  const create = "/api-reference/workspaces/create";
  const open = "/api-reference/workspaces/open";
  const before = statSync(layout.database).ino;
  await server.close();
  // Reproduce an existing installation before it has a workspace directory.
  rmSync(join(home, "workspaces.json"));
  server = await startWorkspaceServer(env);
  assert.equal(statSync(layout.database).ino, before);
  assert.equal((await post(port, host, create, "", { name: "Studio" })).status, 401);
  assert.equal((await post(port, "unknown.localhost:" + port, status, primary.cookie)).status, 421);
  assert.equal(
    (
      await post(
        port,
        host,
        create,
        primary.cookie,
        { name: "Studio" },
        { "x-forwarded-for": "127.0.0.1" },
      )
    ).status,
    403,
  );
  // Another site, a sandboxed frame and a request a browser calls cross-site run nothing.
  const foreign: Record<string, string>[] = [
    { origin: "https://evil.example" },
    { origin: "null" },
    { origin: "https://evil.example", "content-type": "multipart/form-data; boundary=x" },
  ];
  for (const headers of foreign)
    for (const path of [list, "/rpc/workspaces/list"])
      assert.equal((await post(port, host, path, primary.cookie, {}, headers)).status, 403);
  assert.equal(
    (await fetch(root + "/rpc/workspaces/list", { method: "HEAD" })).status,
    405,
    "a HEAD runs no procedure",
  );
  const guarded = await fetch(root + "/api/health");
  assert.equal(guarded.headers.get("x-frame-options"), "DENY");
  assert.equal(guarded.headers.get("content-security-policy"), "frame-ancestors 'none'");
  const answered = await fetch(root + status, { method: "POST", body: "{}" });
  assert.equal(answered.headers.get("cache-control"), "no-store", "no device keeps an answer");
  const large = { padding: "x".repeat(70_000) };
  assert.equal((await post(port, host, status, "", large)).status, 413);
  assert.equal((await post(port, host, status, primary.cookie, large)).status, 200);
  assert.equal((await post(port, host, "/api/auth/x" + "/".repeat(600) + "a")).status, 414);
  // One upgrade nobody can serve is refused, and the server goes on.
  for (const target of ["//", "///", "//a:b", "/rpc/other"])
    assert.match(await upgradeAnswer(port, host, target), /^HTTP\/1\.1 40[04] /);
  assert.match(await upgradeAnswer(port, "unknown.example", "/"), /^HTTP\/1\.1 421 /);
  await malformedFrame(port, host, primary.cookie);
  assert.equal(await socketStatus(port, host, primary.cookie), 101);
  const created = await post(port, host, create, primary.cookie, { name: "Studio" });
  assert.equal(created.status, 200);
  const events = [...created.text.matchAll(/^data: (.+)$/gm)].map((line) => {
    const payload = z.object({ json: z.unknown() }).safeParse(JSON.parse(line[1] ?? ""));
    return payload.success ? payload.data.json : JSON.parse(line[1] ?? "");
  });
  const told = events.flatMap((event) => {
    const parsed = workspaceMakeEventSchema.safeParse(event);
    return parsed.success ? [parsed.data] : [];
  });
  assert.deepEqual(
    told.map((event) => (event.type === "step" ? event.step : event.type)),
    ["steps", "hermes", "plugin", "start", "made"],
  );
  const last = told.at(-1);
  assert.ok(last?.type === "made");
  const entry = last.saved;
  const child = new URL(workspaceOrigin(entry.id, port)).host;
  const childLayout = layoutOf(join(home, "workspaces", entry.id));
  assert.ok(existsSync(childLayout.database));
  assert.notEqual(statSync(childLayout.database).ino, before);
  assert.ok(existsSync(childLayout.hermesLocks));
  assert.ok(existsSync(join(childLayout.hermesHome, "plugins", "novogent")));
  assert.equal((await post(port, child, list, primary.cookie)).status, 401);
  assert.equal((await post(port, host, status, primary.cookie)).status, 200);
  assert.equal(await socketStatus(port, child, primary.cookie), 401);
  assert.equal(await socketStatus(port, host, primary.cookie), 101);
  const setup = await post(port, host, open, primary.cookie, { id: entry.id });
  const link = new URL(z.object({ url: z.url() }).parse(setup.body).url);
  assert.equal(link.host, child);
  const code = new URLSearchParams(link.hash.slice(1)).get("owner");
  assert.ok(code && code !== env.NOVOGENT_OWNER_CODE);
  const record = readWorkspaces(home, port)[0];
  assert.ok(record);
  const internal = "http://127.0.0.1:" + record.port;
  assert.equal((await fetch(internal + "/api/health")).status, 200);
  assert.equal((await fetch(internal + "/api/auth/get-session")).status, 421);
  assert.equal(
    (await fetch(internal + "/plugin/tools/check_authority", { method: "POST" })).status,
    401,
  );
  const signedIn = await fetch(root + "/api/auth/get-session", {
    headers: { cookie: primary.cookie },
  });
  const viewer = z.object({ session: z.object({ id: z.string() }) }).parse(await signedIn.json());
  const asset = appFrameUrl(frameKeyOf(env.BETTER_AUTH_SECRET), "example", viewer.session.id);
  const frame = (address: string) =>
    new Promise<number>((resolve, reject) => {
      request(
        { hostname: "127.0.0.1", port, path: asset, headers: { host: address } },
        (response) => {
          response.resume();
          resolve(response.statusCode ?? 0);
        },
      )
        .on("error", reject)
        .end();
    });
  assert.equal(await frame(host), 404);
  assert.equal(await frame(child), 403);
  // A burst against the primary must still be throttled without blocking a sibling's first signup.
  const signupPath = "/api/auth/sign-up/email";
  const burst = await Promise.all(
    Array.from({ length: 4 }, () => post(port, host, signupPath, "", {})),
  );
  assert.deepEqual(burst.map((result) => result.status).sort(), [403, 403, 403, 429]);
  // Behind the tunnel each visitor has an allowance of its own, which no header it writes renews.
  const visitors = await Promise.all(
    ["203.0.113.1", "203.0.113.2", "203.0.113.3", "203.0.113.4"].map((invented) =>
      post(port, host, signupPath, "", {}, { "x-forwarded-for": `${invented}, 198.51.100.7` }),
    ),
  );
  assert.deepEqual(visitors.map((result) => result.status).sort(), [403, 403, 403, 429]);
  const second = await signUp(child, code);
  assert.equal(second.status, 200);
  assert.ok(second.cookie && second.cookie !== primary.cookie);
  const look = "/api-reference/company/appearance";
  assert.equal(
    z.object({ name: z.string() }).parse((await post(port, child, look, second.cookie)).body).name,
    "Studio",
  );
  assert.equal(
    z.object({ name: z.null() }).parse((await post(port, host, look, primary.cookie)).body).name,
    null,
  );
  assert.equal((await post(port, child, create, second.cookie, { name: "Other" })).status, 403);
  assert.equal((await post(port, host, list, second.cookie)).status, 401);
  await server.close();
  // A restore retires its previous signup code before restarting the service.
  rmSync(childLayout.ownerCode);
  server = await startWorkspaceServer(env);
  assert.deepEqual((await post(port, host, list, primary.cookie)).body, [entry]);
  assert.deepEqual((await post(port, host, open, primary.cookie, { id: entry.id })).body, {
    url: link.origin,
  });
  assert.equal(await socketStatus(port, child, second.cookie), 101);
  assert.ok(readFileSync(childLayout.ownerCode, "utf8").trim() !== code);
  assert.ok(!readFileSync(join(home, "workspaces.json"), "utf8").includes(code));
  assert.deepEqual((await post(port, child, list, second.cookie)).body, null);
  const web = "http://localhost:5732";
  const fromWeb = () => post(port, host, list, primary.cookie, {}, { origin: web });
  assert.equal((await fromWeb()).body, null);
  await server.close();
  rmSync(childLayout.database);
  server = await startWorkspaceServer({
    ...env,
    NODE_ENV: "development",
    CORS_ORIGIN: web,
    TRUSTED_ORIGINS: root,
  });
  const offline = [{ ...entry, available: false }];
  assert.deepEqual((await post(port, host, list, primary.cookie)).body, offline);
  assert.deepEqual((await fromWeb()).body, offline);
  assert.equal((await post(port, child, status, second.cookie)).status, 421);
  assert.equal(existsSync(childLayout.database), false);
});
