import { FAKE_HERMES } from "@novogent/api/company/policy.fixtures";
import { budgetRouter } from "@novogent/api/routers/budget";
import { companyRouter } from "@novogent/api/routers/company";
import { call } from "@orpc/server";
import { existsSync, watch } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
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
  "a missing profile plugin or an unreadable meter keeps the home quarantined",
  { timeout: 15000 },
  async (t) => {
    const { db, owner, issue, connect, machines, second, authority, installations } =
      await setup(t);
    const home = await mkdtemp(join(tmpdir(), "novogent-unready-"));
    const bin = join(home, "hermes.mjs");
    const main = await installations.resolve();
    main.install.home = join(home, "primary");
    main.install.bin = bin;
    second.install.home = home;
    second.install.bin = bin;
    await mkdir(main.install.home);
    t.after(() => rm(home, { recursive: true, force: true }));
    await writeFile(
      bin,
      FAKE_HERMES.replace('status:"enabled"', 'status:"disabled"').replace(
        "{daily:[]}",
        "{daily:null}",
      ),
      { mode: 0o700 },
    );
    const first = await connect(await issue());
    const machine = (await machines())[1];
    assert.ok(machine);
    await authority.manage(owner, { id: machine.id, action: "disconnect" });
    await first.closed;
    await authority.manage(owner, { id: machine.id, action: "reconnect" });
    const check = async () => {
      const session = await connect();
      await session.closed;
      assert.equal(await session.admitted, false);
      assert.equal((await db.select().from(hermesPeer))[0]?.admittedAt, null);
      assert.equal(installations.destination(machine.id), undefined);
      assert.equal(existsSync(join(home, "novogent", "server.json")), false);
      assert.equal(existsSync(join(home, "novogent", "authority.json")), false);
    };
    await check();
    await writeFile(bin, FAKE_HERMES.replace("{daily:[]}", "{daily:null}"));
    await check();
  },
);

test(
  "an admitted companion isolates callbacks on loopback and retires the grant on disconnect",
  { timeout: 15_000 },
  async (t) => {
    const { db, owner, issue, connect, machines, second, authority, installations } =
      await setup(t);
    const home = await mkdtemp(join(tmpdir(), "novogent-peer-plugin-"));
    const main = await installations.resolve();
    const bin = join(home, "hermes.mjs");
    await writeFile(bin, FAKE_HERMES, { mode: 0o700 });
    main.install.home = join(home, "primary");
    main.install.bin = bin;
    second.install.home = home;
    second.install.bin = bin;
    await mkdir(main.install.home);
    const context = {
      db,
      installations,
      session: owner,
      hermes: installations.resolve,
      trustedOrigins: [],
    };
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
    assert.equal((await db.select().from(hermesPeer))[0]?.admittedAt, null);
    assert.equal(installations.destination(machine.id), undefined);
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
      }).catch((cause: unknown) => {
        throw new Error(`Loopback callback failed during ${name}`, { cause });
      });
    const first = await open();
    const readRevision = async () =>
      z
        .object({ revision: z.uuid() })
        .parse(JSON.parse(await readFile(join(directory, "authority.json"), "utf8")));
    const allowed = async (grant: { url: string; token: string }, revision: string) => {
      const response = await submit(grant, "check_authority", { revision });
      assert.equal(response.status, 200);
      return z
        .object({ ok: z.literal(true), result: z.object({ allowed: z.boolean() }) })
        .parse(await response.json()).result.allowed;
    };
    second.bot("default").listTopics = async () => [
      {
        id: "s1",
        title: "Decision",
        preview: null,
        lastReply: null,
        at: null,
        messages: 0,
        running: true,
        pinned: false,
        archived: false,
        startedAt: null,
      },
    ];
    const valid = { title: "Shared a decision", level: 2 };
    assert.equal(
      (await submit(first, "record_decision", valid, { person: owner.user.id })).status,
      422,
    );
    assert.equal((await submit(first, "record_decision", valid, { profile: "other" })).status, 403);
    const search = await submit(first, "find_novogent_action", { words: "company.setAppearance" });
    assert.equal(search.status, 200);
    assert.ok((await db.select().from(hermesPeer))[0]?.admittedAt);
    assert.equal(await first.link.admitted, true);
    assert.equal((await machines())[1]?.state, "online");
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
    assert.equal(rows[0]?.topic, "s1");
    const workspace = async (root: string) =>
      z
        .object({ shared: z.boolean() })
        .parse(JSON.parse(await readFile(join(root, "novogent", "workspace.json"), "utf8")));
    assert.equal((await workspace(home)).shared, false);
    assert.equal((await workspace(main.install.home)).shared, true);
    const old = await readRevision();
    assert.equal(await allowed(first, old.revision), true);
    await call(budgetRouter.pauseAll, undefined, { context });
    assert.equal(existsSync(join(home, "ESTOP")), true);
    assert.equal(await allowed(first, old.revision), false);
    await call(budgetRouter.resumeAll, undefined, { context });
    assert.equal(existsSync(join(home, "ESTOP")), false);
    assert.equal(await allowed(first, old.revision), true);
    await manage("disconnect");
    await first.link.closed;
    assert.equal(existsSync(file), false);
    const before = await call(companyRouter.policy, undefined, { context });
    const tightened = await call(
      companyRouter.setPolicy,
      {
        policy: { ...before.policy, holdSends: false },
        updatedAt: before.updatedAt,
      },
      { context },
    );
    assert.equal(tightened.applied?.everyBot, false);
    assert.deepEqual(JSON.parse(await readFile(join(directory, "held-sends.json"), "utf8")), {
      hold: true,
    });
    assert.deepEqual(
      JSON.parse(await readFile(join(main.install.home, "novogent", "held-sends.json"), "utf8")),
      { hold: false },
    );
    const again = await open();
    assert.equal(await again.link.admitted, true);
    assert.equal(await allowed(again, old.revision), false);
    const current = await readRevision();
    assert.notEqual(current.revision, old.revision);
    assert.equal(await allowed(again, current.revision), true);
    assert.deepEqual(JSON.parse(await readFile(join(directory, "held-sends.json"), "utf8")), {
      hold: false,
    });
    const audit = await call(companyRouter.audit, { subjects: ["policy"] }, { context });
    const entry = audit.entries[0];
    assert.ok(entry?.subject === "policy");
    assert.deepEqual(entry.reach, { reached: 2, of: 2 });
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
