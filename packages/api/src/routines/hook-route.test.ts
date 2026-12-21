import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { forwardHook } from "./hook-route";

/** Stands in for Hermes's webhook listener: records each call and accepts it as Hermes does. */
async function listener(dropFirstReply = false) {
  const calls: { url: string; headers: IncomingHttpHeaders; body: string }[] = [];
  const server = createServer((request, response) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk: string) => (body += chunk));
    request.on("end", () => {
      calls.push({ url: request.url ?? "", headers: request.headers, body });
      if (dropFirstReply && calls.length === 1) {
        response.destroy();
        return;
      }
      response.writeHead(202, { "content-type": "application/json" });
      response.end(JSON.stringify({ status: "accepted" }));
    });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  return {
    calls,
    port: typeof address === "object" && address ? address.port : 0,
    close: () => server.close(),
  };
}

/** A hub whose Hermes config names the listener on `port`, counting how often it is read. */
async function hubWith(t: TestContext, port: number) {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  t.after(() => hub.close());
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  let asked = 0;
  t.mock.method(hub.api, "request", async () => {
    asked += 1;
    return { platforms: { webhook: { enabled: true, extra: { host: "127.0.0.1", port } } } };
  });
  const targets: string[] = [];
  const hermes = async (target: string) => {
    targets.push(target);
    return hub;
  };
  return { bot: botIdOf(hub, "ada"), hermes, targets, asked: () => asked };
}

const call = (path: string, init: RequestInit) =>
  new Request(`http://server${path}`, { method: "POST", ...init });

test("a call reaches the Bot's route on Hermes's listener with the sender's headers and body", async (t) => {
  const hermes = await listener();
  try {
    const { bot, hermes: hub, targets } = await hubWith(t, hermes.port);
    const answer = await forwardHook(
      call(`/hooks/${bot}/332c455dad2a`, {
        headers: {
          "content-type": "application/json",
          "x-webhook-signature-v2": "signed",
          "x-webhook-timestamp": "1764600000",
          cookie: "better-auth.session_token=person",
        },
        body: '{"event_type":"push"}',
      }),
      { bot, hook: "332c455dad2a", hermes: hub },
    );
    assert.equal(answer.status, 202);
    assert.deepEqual(targets, [bot]);
    assert.deepEqual(await answer.json(), { status: "accepted" });
    const [seen] = hermes.calls;
    assert.equal(seen?.url, "/p/ada/webhooks/ada-332c455dad2a");
    assert.equal(seen?.headers["x-webhook-signature-v2"], "signed");
    assert.equal(seen?.headers.cookie, undefined);
    assert.equal(seen?.body, '{"event_type":"push"}');
  } finally {
    hermes.close();
  }
});

test("a lost response never replays a webhook and the next delivery checks the address", async (t) => {
  const target = await listener(true);
  try {
    const { bot, hermes, asked } = await hubWith(t, target.port);
    const deliver = (body: string) =>
      forwardHook(call(`/hooks/${bot}/1`, { body }), { bot, hook: "1", hermes });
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
  const { bot: ada, hermes, asked, targets } = await hubWith(t, 1);
  const small = { body: "{}" };
  const refusal = (bot: string, hook: string, init: RequestInit = small) =>
    forwardHook(call(`/hooks/${bot}/${hook}`, init), { bot, hook, hermes }).then((r) => r.status);
  assert.equal(await refusal("..", "1"), 404);
  assert.equal(await refusal("ada", "1"), 404);
  assert.equal(await refusal(ada, "Not A Route"), 404);
  assert.equal(await refusal(ada, "bora-1"), 404);
  assert.equal(await refusal(ada, "1", { body: "x".repeat(1_048_577) }), 413);
  assert.deepEqual(targets, []);
  assert.equal(await refusal(`b~${"f".repeat(32)}`, "1"), 404);
  assert.equal(asked(), 0);
});
