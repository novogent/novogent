import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { test, type TestContext } from "node:test";

import { enrollmentFixture } from "@novogent/api/company/enrollment.fixtures";
import { WebSocket } from "ws";

import { connectCompanion } from "./companion-link";
import { PEER_PATH, peerUpgrade } from "./peer-socket";

async function setup(t: TestContext) {
  const fixture = await enrollmentFixture(t);
  const server = createServer();
  server.on("upgrade", peerUpgrade(fixture.authority, new Set()));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  const abort = new AbortController();
  t.after(() => {
    abort.abort();
    server.close();
  });
  const config = {
    origin,
    company: fixture.primary.id,
    credential: randomBytes(32).toString("base64url"),
    bin: "unused",
    agentDir: "unused",
    address: "studio",
  };
  const { identity } = await fixture.second.discover();
  const connect = (grant?: string, company = config.company) =>
    connectCompanion({ ...config, company }, fixture.second, identity, abort.signal, grant);
  return { ...fixture, origin, connect };
}

test("a companion proves its company before enrollment and loses the live socket on revocation", async (t) => {
  const { connect, issue, owner, machines, authority } = await setup(t);
  const code = await issue();
  await assert.rejects(connect(code, randomUUID()));
  const link = await connect(code);
  const row = (await machines())[1];
  assert.ok(row);
  assert.equal(row.state, "pending");
  assert.ok((await authority.manage(owner, { id: row.id, action: "test" })).ok);
  await assert.rejects(connect(code));
  await authority.manage(owner, { id: row.id, action: "disconnect" });
  await link.closed;
  await assert.rejects(connect());
  await authority.manage(owner, { id: row.id, action: "reconnect" });
  const again = await connect();
  await authority.manage(owner, { id: row.id, action: "revoke" });
  await again.closed;
  await assert.rejects(connect());
  assert.equal((await machines()).length, 1);
});

test("browser origins, company cookies, untrusted proxies and query strings cannot open a peer channel", async (t) => {
  const { origin } = await setup(t);
  const target = origin.replace("http:", "ws:") + PEER_PATH;
  for (const options of [
    { origin },
    { headers: { Cookie: "" } },
    { headers: { "X-Forwarded-Proto": "https" } },
  ]) {
    const socket = new WebSocket(target, options);
    await assert.rejects(once(socket, "open"));
  }
  const query = new WebSocket(target + "?address=studio");
  await assert.rejects(once(query, "open"));
});
