import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { enrollmentFixture } from "../company/enrollment.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { listCalls } from "./calls";
import { forwardHook } from "./hook-route";

/** Stands in for Hermes's webhook listener: records each call and accepts it as Hermes does. */
const sign = (key: Buffer, body: Buffer) =>
  "sha256=" + createHmac("sha256", key).update(body).digest("hex");

async function listener(dropFirstReply = false, key?: Buffer) {
  const calls: { url: string; headers: IncomingHttpHeaders; body: string }[] = [];
  let accepted = 0;
  const server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on("data", (chunk: Buffer) => chunks.push(chunk));
    request.on("end", () => {
      const body = Buffer.concat(chunks);
      calls.push({ url: request.url ?? "", headers: request.headers, body: body.toString("utf8") });
      if (key && request.headers["x-hub-signature-256"] !== sign(key, body)) {
        response.writeHead(404);
        response.end(JSON.stringify({ error: request.headers["x-hub-signature-256"] }));
        return;
      }
      accepted++;
      if (dropFirstReply && calls.length === 1) {
        response.destroy();
        return;
      }
      response.writeHead(202, { "content-type": "application/json", "set-cookie": "private" });
      response.end(
        JSON.stringify({ status: "accepted", delivery_id: request.headers["x-hub-signature-256"] }),
      );
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  return {
    calls,
    accepted: () => accepted,
    port: typeof address === "object" && address ? address.port : 0,
    close: () => server.close(),
  };
}

function routeOn(hub: HermesHub, profile: string, port: number) {
  const jobs = ["332c455dad2a", "1"].map((id) => ({ id, profile }));
  let asked = 0;
  hub.api.request = async (_method, path, input) => {
    if (path === "/api/cron/jobs") {
      assert.equal(input.query?.profile, profile);
      return input.schema.parse(jobs);
    }
    assert.equal(input.profile, "default");
    if (path === "/api/webhooks")
      return input.schema.parse({
        subscriptions: jobs.map(({ id }) => ({
          name: `${profile}-${id}`,
          signature: "github",
          secret_set: true,
          description: `Starts routine ${id} of ${profile} (Novogent)`,
        })),
      });
    if (path === "/api/status")
      return input.schema.parse({
        gateway_running: true,
        gateway_platforms: {
          webhook: { state: "connected", listener_base: `http://127.0.0.1:${port}` },
        },
      });
    assert.equal(path, "/api/config");
    asked++;
    return input.schema.parse({
      platforms: { webhook: { enabled: true, extra: { host: "127.0.0.1", port } } },
    });
  };
  return () => asked;
}

async function hubWith(t: TestContext, port: number) {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  t.after(() => hub.close());
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const asked = routeOn(hub, "ada", port);
  const targets: (string | undefined)[] = [];
  const hermes = async (target?: string) => {
    targets.push(target);
    return hub;
  };
  return { bot: botIdOf(hub, "ada"), source: { db: store.db, hermes }, targets, asked };
}

const call = (path: string, init: RequestInit) =>
  new Request(`http://server${path}`, { method: "POST", ...init });

test("a call reaches the Bot's route on Hermes's listener with the sender's headers and body", async (t) => {
  const hermes = await listener();
  try {
    const { bot, source, targets } = await hubWith(t, hermes.port);
    const answer = await forwardHook(
      call(`/hooks/${bot}/332c455dad2a`, {
        headers: {
          "content-type": "application/json",
          "x-webhook-signature-v2": "signed",
          "x-webhook-timestamp": "1764600000",
          cookie: "better-auth.session_token=person",
          authorization: "private",
          "x-api-key": "private",
        },
        body: '{"event_type":"push"}',
      }),
      { bot, hook: "332c455dad2a", ...source },
    );
    assert.equal(answer.status, 202);
    assert.deepEqual(targets, [bot, bot], "the same binding is verified after the only POST");
    assert.deepEqual(await answer.json(), { status: "accepted" });
    const [seen] = hermes.calls;
    assert.equal(seen?.url, "/p/ada/webhooks/ada-332c455dad2a");
    assert.equal(seen?.headers["x-webhook-signature-v2"], "signed");
    assert.equal(seen?.headers.cookie, undefined);
    assert.equal(seen?.headers.authorization, undefined);
    assert.equal(seen?.headers["x-api-key"], undefined);
    assert.equal(seen?.body, '{"event_type":"push"}');
    const [logged] = await listCalls(source.db, { botId: bot, routineId: "332c455dad2a" });
    assert.deepEqual([logged?.event, logged?.outcome, logged?.trial], ["push", "started", false]);
  } finally {
    hermes.close();
  }
});

test("a lost response never replays a webhook and the next delivery checks the address", async (t) => {
  const target = await listener(true);
  try {
    const { bot, source, asked } = await hubWith(t, target.port);
    const deliver = (body: string) =>
      forwardHook(call(`/hooks/${bot}/1`, { body }), { bot, hook: "1", ...source });
    const first = await deliver("one");
    assert.equal(first.status, 503);
    assert.deepEqual(await first.json(), { error: "Delivery unknown" });
    assert.equal((await deliver("two")).status, 202);
    assert.deepEqual(
      target.calls.map((entry) => entry.body),
      ["one", "two"],
    );
    assert.equal(asked(), 2);
  } finally {
    target.close();
  }
});

test("an invalid target or a body over the limit never reaches the listener", async (t) => {
  const { bot: ada, source, asked, targets } = await hubWith(t, 1);
  const small = { body: "{}" };
  const refusal = (bot: string, hook: string, init: RequestInit = small) =>
    forwardHook(call(`/hooks/${bot}/${hook}`, init), { bot, hook, ...source }).then(
      (r) => r.status,
    );
  assert.equal(await refusal("..", "1"), 404);
  assert.equal(await refusal("ada", "1"), 404);
  assert.equal(await refusal(ada, "Not A Route"), 404);
  assert.equal(await refusal(ada, "bora-1"), 404);
  assert.equal(await refusal(ada, "1", { body: "x".repeat(1_048_577) }), 413);
  assert.deepEqual(targets, []);
  assert.equal(await refusal(`b~${"f".repeat(32)}`, "1"), 404);
  assert.equal(asked(), 0);
});

test("namesake hooks verify exact bytes only on the chosen home, including a full-size peer delivery", async (t) => {
  const { db, installations, connect, roster, second } = await enrollmentFixture(t);
  const localKey = randomBytes(32);
  const remoteKey = randomBytes(32);
  const local = await listener(false, localKey);
  const remote = await listener(false, remoteKey);
  t.after(() => {
    local.close();
    remote.close();
  });
  routeOn(await installations.resolve(), "default", local.port);
  routeOn(second, "default", remote.port);
  const link = connect();
  await installations.attachRemote(link);
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  const body = Buffer.alloc(1_048_576, 255);
  const deliver = (bot: string, key: Buffer) =>
    forwardHook(
      call(`/hooks/${bot}/1`, { body, headers: { "x-hub-signature-256": sign(key, body) } }),
      { bot, hook: "1", db, installations, hermes: installations.resolve },
    );
  const wrong = await deliver(b.id, localKey);
  assert.equal(wrong.status, 404);
  assert.deepEqual(await wrong.json(), { error: "Not found" });
  assert.deepEqual([local.accepted(), remote.accepted()], [0, 0]);
  const right = await deliver(b.id, remoteKey);
  assert.equal(right.status, 202);
  assert.equal(right.headers.get("set-cookie"), null);
  assert.deepEqual(await right.json(), { status: "accepted" });
  assert.deepEqual([local.accepted(), remote.accepted()], [0, 1]);
  link.close();
  assert.equal((await deliver(b.id, remoteKey)).status, 503);
  assert.deepEqual([local.calls.length, remote.calls.length], [0, 2]);
});
