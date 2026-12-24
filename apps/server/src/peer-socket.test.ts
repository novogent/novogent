import { FAKE_HERMES } from "@novogent/api/company/policy.fixtures";
import { budgetRouter } from "@novogent/api/routers/budget";
import { companyRouter } from "@novogent/api/routers/company";
import { call } from "@orpc/server";
import { existsSync, watch } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hermesPeer } from "@novogent/db/schema/installations";
import { decision, companyAppearance } from "@novogent/db/schema/company";
import { z } from "zod";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { test, type TestContext } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

import { enrollmentFixture } from "@novogent/api/company/enrollment.fixtures";
import { enrolledKey, greetCompany, pairingKeys } from "@novogent/api/company/handshake";
import { WebSocket, WebSocketServer } from "ws";

import { connectCompanion } from "./companion-link";
import { PEER_PATH, peerUpgrade } from "./peer-socket";

/** The company's address as a proxy on its computer serves it. */
const PUBLIC_HOST = "company.example";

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
      new Set([`https://${PUBLIC_HOST}`]),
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
  const connect = (grant?: string, change: Partial<typeof config> = {}) =>
    connectCompanion({ ...config, ...change }, fixture.second, identity, abort.signal, grant);
  return { ...fixture, origin, config, connect, identity };
}

const peerAddress = (origin: string) => origin.replace("http:", "ws:") + PEER_PATH;

/** A server between a machine and its company, which keeps what both say. */
async function eavesdropper(t: TestContext, company: string) {
  const server = new WebSocketServer({ port: 0, host: "127.0.0.1" });
  await once(server, "listening");
  t.after(() => {
    for (const socket of server.clients) socket.terminate();
    server.close();
  });
  const { port } = z.object({ port: z.number() }).parse(server.address());
  const heard = { machine: [] as string[], company: [] as string[] };
  let answer: string | undefined;
  const repeat = { machine: () => {}, company: () => {} };
  server.on("connection", (machine) => {
    heard.machine.length = 0;
    if (answer !== undefined) {
      machine.on("message", (data) => {
        heard.machine.push(String(data));
        if (heard.machine.length === 1) machine.send(answer ?? "");
      });
      return;
    }
    const upstream = new WebSocket(peerAddress(company));
    const open = once(upstream, "open");
    machine.on("message", async (data, binary) => {
      heard.machine.push(String(data));
      await open;
      repeat.machine = () => upstream.send(data, { binary });
      repeat.machine();
    });
    upstream.on("message", (data, binary) => {
      heard.company.push(String(data));
      repeat.company = () => machine.send(data, { binary });
      repeat.company();
    });
    machine.once("close", () => upstream.terminate());
    upstream.once("close", () => machine.terminate());
  });
  return {
    origin: `http://127.0.0.1:${port}`,
    heard,
    /** Sends the last frame of one end on once more. */
    repeat,
    /** From here on it is alone and answers every machine with `recorded`. */
    replay: (recorded: string) => {
      answer = recorded;
    },
  };
}

test("neither end's recorded handshake opens another connection, and no secret crosses", async (t) => {
  const { origin, config, issue, connect, machines } = await setup(t);
  const between = await eavesdropper(t, origin);
  const code = await issue();
  const paired = await connect(code, { origin: between.origin });
  paired.close();
  await paired.closed;
  const pairing = JSON.stringify(between.heard);
  const keys = [code, config.credential, enrolledKey(config.credential), pairingKeys(code).key];
  for (const value of keys) assert.ok(!pairing.includes(value));

  between.heard.company.length = 0;
  const link = await connect(undefined, { origin: between.origin });
  const [welcome] = between.heard.company;
  const said = between.heard.machine.slice(0, 2);
  assert.ok(welcome && said.length === 2);
  assert.ok(!JSON.stringify(between.heard).includes(enrolledKey(config.credential)));
  link.close();
  await link.closed;

  between.replay(welcome);
  await assert.rejects(connect(undefined, { origin: between.origin }));
  assert.equal(between.heard.machine.length, 1, "the machine said nothing after its greeting");
  await assert.rejects(connect(await issue(), { origin: between.origin }));
  assert.equal(between.heard.machine.length, 1);

  const machine = new WebSocket(peerAddress(origin));
  await once(machine, "open");
  const closed = once(machine, "close");
  const [greeting, entry] = said;
  assert.ok(greeting && entry);
  machine.send(greeting);
  await once(machine, "message");
  machine.send(entry);
  await closed;
  assert.equal((await machines())[1]?.state, "offline");
});

test("whoever relays a live link can neither read its frames nor add one", async (t) => {
  const { origin, issue, connect, machines, authority, owner } = await setup(t);
  const between = await eavesdropper(t, origin);
  const paired = await connect(await issue());
  paired.close();
  await paired.closed;
  const id = (await machines())[1]?.id;
  assert.ok(id);
  for (const end of ["company", "machine"] as const) {
    between.heard.company.length = 0;
    // The company ends a machine's link when its Hermes cannot be prepared, as here. A pairing's
    // link prepares none, so only the repeated frame can end it.
    const link = await connect(await issue(id), {
      origin: between.origin,
      credential: randomBytes(32).toString("base64url"),
    });
    assert.ok((await authority.manage(owner, { id, action: "test" })).ok, "the relay passes calls");
    const [, ...calls] = between.heard.company;
    const [, , ...answers] = between.heard.machine;
    assert.ok(calls.length && answers.length);
    const session = z.object({ connection: z.string() });
    const { connection } = session.parse(JSON.parse(between.heard.company[0] ?? ""));
    for (const frame of [...calls, ...answers]) assert.ok(!frame.includes(connection));
    await delay(50);
    assert.equal(link.signal.aborted, false, "the link holds until a frame is repeated");
    between.repeat[end]();
    await link.closed;
    while ((await machines())[1]?.state !== "offline") await delay(10);
  }
});

test("a wrong code or credential is refused and uses nothing up", async (t) => {
  const { connect, issue, machines } = await setup(t);
  const other = randomBytes(32).toString("base64url");
  const code = await issue();
  await assert.rejects(connect(other));
  await assert.rejects(connect());
  assert.equal((await machines()).length, 1);
  const paired = await connect(code);
  paired.close();
  await paired.closed;
  await assert.rejects(connect(undefined, { credential: other }));
  const link = await connect();
  assert.equal((await machines())[1]?.state, "pending");
  link.close();
  await link.closed;
});

test(
  "idle strangers make room for a machine and are closed after a few seconds",
  { timeout: 15_000 },
  async (t) => {
    const { origin, connect, issue } = await setup(t);
    const idle = await Promise.all(
      Array.from({ length: 40 }, async () => {
        const socket = new WebSocket(peerAddress(origin));
        socket.on("error", () => undefined);
        const closed = once(socket, "close");
        await once(socket, "open");
        return { closed };
      }),
    );
    const link = await connect(await issue());
    await Promise.all(idle.map(({ closed }) => closed));
    assert.equal(link.signal.aborted, false, "a proven machine outlives the strangers");
    link.close();
    await link.closed;
  },
);

test("a machine that only names itself holds one place, and an IPv6 network holds eight", async (t) => {
  const { origin, connect, issue, config, identity, machines } = await setup(t);
  const paired = await connect(await issue());
  paired.close();
  await paired.closed;
  /** Opens a socket from every address and answers how many the company still holds. */
  const flood = async (addresses: string[], greets: boolean) => {
    const sockets = await Promise.all(
      addresses.map(async (address) => {
        const headers = {
          Host: PUBLIC_HOST,
          "X-Forwarded-Proto": "https",
          "X-Forwarded-For": address,
        };
        const socket = new WebSocket(peerAddress(origin), { headers });
        socket.on("error", () => undefined);
        const settled = Promise.race([
          once(socket, "message"),
          once(socket, "close"),
          ...(greets ? [] : [delay(500)]),
        ]);
        await once(socket, "open");
        const { greeting } = greetCompany(config.company, identity, config.credential);
        if (greets) socket.send(JSON.stringify(greeting));
        await settled;
        return socket;
      }),
    );
    await delay(100);
    return sockets.filter(({ readyState }) => readyState === WebSocket.OPEN);
  };
  const many = (address: (index: number) => string) =>
    Array.from({ length: 40 }, (_, i) => address(i));
  const named = await flood(
    many((i) => `192.0.2.${i + 1}`),
    true,
  );
  assert.equal(named.length, 1);
  const network = await flood(
    many((i) => `2001:db8::${i + 1}:0:0:1`),
    false,
  );
  assert.equal(network.length, 8);
  const apart = await flood(
    many((i) => `2001:db8:0:${i + 1}::1`),
    false,
  );
  assert.equal(apart.length, 40);
  const link = await connect();
  assert.equal((await machines())[1]?.state, "pending");
  link.close();
  await link.closed;
  for (const socket of [...named, ...network, ...apart]) socket.terminate();
});

test("a companion proves its company before enrollment and loses the live socket on revocation", async (t) => {
  const { connect, issue, owner, machines, authority } = await setup(t);
  const code = await issue();
  await assert.rejects(connect(code, { company: randomUUID() }));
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
    second.bot("default").topicOf = async (session) => (session === "s1" ? session : null);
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
    // Nobody stands behind this turn, so it records nothing for the company to act on.
    assert.equal((await submit(first, "record_decision", valid)).status, 422);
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
    assert.equal((await db.select().from(decision)).length, 0);
    await manage("disconnect");
    await again.link.closed;
    assert.equal(existsSync(file), false);
  },
);

test("browser origins, company cookies, untrusted proxies and query strings cannot open a peer channel", async (t) => {
  const { origin } = await setup(t);
  const target = peerAddress(origin);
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
