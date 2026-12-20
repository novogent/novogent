import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { test } from "node:test";

import type { HermesHub } from "@novogent/hermes";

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
function hubWith(port: number) {
  let asked = 0;
  const hub = {
    api: {
      request: async () => {
        asked += 1;
        return { platforms: { webhook: { enabled: true, extra: { host: "127.0.0.1", port } } } };
      },
    },
  } as unknown as HermesHub;
  return { hermes: async () => hub, asked: () => asked };
}

const call = (path: string, init: RequestInit) =>
  new Request(`http://server${path}`, { method: "POST", ...init });

test("a call reaches the Bot's route on Hermes's listener with the sender's headers and body", async () => {
  const hermes = await listener();
  try {
    const { hermes: hub } = hubWith(hermes.port);
    const answer = await forwardHook(
      call("/hooks/ada/ada-332c455dad2a", {
        headers: {
          "content-type": "application/json",
          "x-webhook-signature-v2": "signed",
          "x-webhook-timestamp": "1764600000",
          cookie: "better-auth.session_token=person",
        },
        body: '{"event_type":"push"}',
      }),
      { bot: "ada", hook: "ada-332c455dad2a", hermes: hub },
    );
    assert.equal(answer.status, 202);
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

test("a lost response never replays a webhook and the next delivery checks the address", async () => {
  const target = await listener(true);
  try {
    const { hermes, asked } = hubWith(target.port);
    const deliver = (body: string) =>
      forwardHook(call("/hooks/ada/ada-1", { body }), { bot: "ada", hook: "ada-1", hermes });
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

test("a malformed name or a body over the limit is refused before Hermes is asked", async () => {
  const { hermes, asked } = hubWith(1);
  const small = { body: "{}" };
  const refusal = (bot: string, hook: string, init: RequestInit = small) =>
    forwardHook(call(`/hooks/${bot}/${hook}`, init), { bot, hook, hermes }).then((r) => r.status);
  assert.equal(await refusal("..", "ada-1"), 404);
  assert.equal(await refusal("ada", "Not A Route"), 404);
  assert.equal(await refusal("ada", "ada-1", { body: "x".repeat(1_048_577) }), 413);
  assert.equal(asked(), 0);
});
