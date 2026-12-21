import { existsSync, watch } from "node:fs";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { botBinding, hermesPeer } from "@novogent/db/schema/installations";
import { decision, companyAppearance } from "@novogent/db/schema/company";
import { z } from "zod";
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
  server.on(
    "upgrade",
    peerUpgrade(
      {
        server: {
          db: fixture.db,
          installations: fixture.installations,
          hermes: fixture.installations.resolve,
          trustedOrigins: [],
        },
        markdown: () => ({ html: [], previews: [], pictures: [], widgets: [], views: [] }),
        viewNamed: async () => null,
      },
      new Set(),
    ),
  );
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

test(
  "an admitted companion isolates callbacks on loopback and retires the grant on disconnect",
  { timeout: 15_000 },
  async (t) => {
    const { db, owner, issue, connect, machines, second, authority } = await setup(t);
    const home = await mkdtemp(join(tmpdir(), "novogent-peer-plugin-"));
    second.install.home = home;
    t.after(() => rm(home, { recursive: true, force: true }));
    const directory = join(home, "novogent");
    const file = join(directory, "server.json");
    await mkdir(directory);
    const pair = await connect(await issue());
    const machine = (await machines())[1];
    assert.ok(machine);
    assert.equal(machine.state, "pending");
    assert.equal(existsSync(file), false);
    const manage = (action: "disconnect" | "reconnect" | "revoke") =>
      authority.manage(owner, { id: machine.id, action });
    await manage("disconnect");
    await pair.closed;
    // Readiness is a prerequisite. This fixture has exactly one companion.
    await db.update(hermesPeer).set({ admittedAt: new Date() });
    const lease = z.object({
      url: z.string().regex(/^http:\/\/127\.0\.0\.1:[0-9]+$/),
      token: z.string().length(43),
    });
    const open = async () => {
      await manage("reconnect");
      const ready = Promise.withResolvers<void>();
      const watcher = watch(directory, (_, name) => {
        if (name === "server.json" && existsSync(file)) ready.resolve();
      });
      try {
        const link = await connect();
        await Promise.race([
          ready.promise,
          link.closed.then(() => {
            throw new Error("Companion shut down before activation");
          }),
        ]);
        return { link, ...lease.parse(JSON.parse(await readFile(file, "utf8"))) };
      } finally {
        watcher.close();
      }
    };
    const submit = (
      grant: { url: string; token: string },
      name: string,
      args: object,
      extra: object = {},
    ) =>
      fetch(grant.url + "/plugin/tools/" + name, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + grant.token },
        body: JSON.stringify({ profile: "default", session: "s1", args, ...extra }),
      });
    const first = await open();
    const valid = { title: "Shared a decision", level: 2 };
    assert.equal(
      (await submit(first, "record_decision", valid, { person: owner.user.id })).status,
      422,
    );
    assert.equal((await submit(first, "record_decision", valid, { profile: "other" })).status, 403);
    const search = await submit(first, "find_novogent_action", { words: "company.setAppearance" });
    assert.equal(search.status, 200);
    assert.match(await search.text(), /company\.setAppearance/);
    const change = await submit(first, "run_novogent_action", {
      action: "company.setAppearance",
      input: { hue: 40, colour: null },
    });
    assert.equal(change.status, 422);
    assert.equal((await db.select().from(companyAppearance)).length, 0);
    assert.equal((await submit(first, "record_decision", valid)).status, 200);
    const rows = await db.select().from(decision);
    assert.equal(rows.length, 1);
    const binding = (await db.select().from(botBinding)).find(
      (item) => item.installationId === machine.id,
    );
    assert.ok(binding);
    assert.equal(rows[0]?.botId, binding.botId);
    assert.equal(rows[0]?.actorKind, "bot");
    await manage("disconnect");
    await first.link.closed;
    assert.equal(existsSync(file), false);
    const again = await open();
    assert.ok(first.token !== again.token);
    assert.equal(
      (await submit({ ...again, token: first.token }, "record_decision", valid)).status,
      401,
    );
    assert.equal((await db.select().from(decision)).length, 1);
    await manage("disconnect");
    await again.link.closed;
    assert.equal(existsSync(file), false);
  },
);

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
