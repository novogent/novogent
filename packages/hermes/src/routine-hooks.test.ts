import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import { test, type TestContext } from "node:test";

import { z } from "zod";

import { HermesHub } from "./hub";
import { listenerAddress, openListener, readListener } from "./routine-hooks";

const pin = z.object({
  config: z.object({
    platforms: z.object({
      webhook: z.object({
        extra: z.object({ host: z.literal("127.0.0.1"), port: z.int().positive() }),
      }),
    }),
  }),
});

function home(t: TestContext) {
  const hub = new HermesHub({ install: { bin: "unused", home: "unused", agentDir: "unused" } });
  t.after(() => hub.close());
  const state = {
    host: "127.0.0.1",
    port: 0,
    base: "",
    enabled: false,
    starts: 0,
  };
  hub.api.request = async (method, path, input) => {
    assert.equal(input.profile, "default");
    if (path === "/api/status")
      return input.schema.parse({
        gateway_running: true,
        gateway_platforms: { webhook: { state: "connected", listener_base: state.base } },
      });
    if (path === "/api/webhooks/enable") {
      state.starts++;
      state.enabled = true;
      return input.schema.parse({ restart_started: true });
    }
    assert.equal(path, "/api/config");
    if (method === "PUT") {
      state.port = pin.parse(input.body).config.platforms.webhook.extra.port;
      return input.schema.parse({ ok: true });
    }
    const extra = state.port ? { host: state.host, port: state.port } : {};
    return input.schema.parse({ platforms: { webhook: { enabled: state.enabled, extra } } });
  };
  return { hub, state };
}

test("a configured port is private and must match this gateway's live binding", async (t) => {
  const { hub, state } = home(t);
  state.port = 5735;
  state.enabled = true;
  state.base = "http://127.0.0.1:5736";
  assert.equal(await listenerAddress(hub), null);
  state.base = "http://127.0.0.1:5735";
  assert.equal(await listenerAddress(hub), state.base);
  for (const host of ["0.0.0.0", "::", "example.test", "127.0.0.1@example.test"]) {
    state.host = host;
    assert.equal(await listenerAddress(hub), null);
  }
  state.host = "::1";
  state.base = "http://[::1]:5735";
  assert.equal(await listenerAddress(hub), state.base);
});

test("two homes cannot share an occupied or pending port and concurrent profiles start once", async (t) => {
  const occupied = createServer();
  occupied.listen(0, "127.0.0.1");
  await once(occupied, "listening");
  t.after(() => {
    occupied.close();
  });
  const address = occupied.address();
  assert.ok(address && typeof address !== "string");
  const a = home(t);
  const b = home(t);
  assert.deepEqual(
    await Promise.all([
      openListener(a.hub, "ada", address.port),
      openListener(a.hub, "default", address.port),
    ]),
    ["starting", "starting"],
  );
  assert.equal(a.state.starts, 1);
  const first = await readListener(a.hub);
  assert.equal(first.host, "127.0.0.1");
  assert.notEqual(first.port, address.port);
  assert.equal(await openListener(b.hub, "default", first.port), "starting");
  const second = await readListener(b.hub);
  assert.notEqual(second.port, first.port);
  assert.notEqual(second.port, address.port);
});
