import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesHub } from "./hub";
import { serverSignIns, serverStates } from "./mcp";

test("a server that needs a sign-in is told from one that is down or was not used yet", async () => {
  const states = await serverStates({
    call: async (_method, _params, schema) =>
      schema.parse({
        servers: [
          { name: "gmail", status: "failed", needs_auth: true },
          { name: "shop", status: "failed" },
          { name: "wiki", status: "connected" },
          { name: "notes", status: "lazy" },
          { name: "maps", status: "connecting" },
        ],
      }),
  });
  assert.deepEqual(
    states.map(({ state }) => state),
    ["signIn", "down", "ok", "unknown", "slow"],
  );
});

test("a server sign-in belongs to its owner and the same live Bot in the same home", async (t) => {
  const home = new HermesHub({ install: { bin: "unused", agentDir: "unused", home: "first" } });
  const other = new HermesHub({ install: { bin: "unused", agentDir: "unused", home: "second" } });
  t.after(() => home.close());
  t.after(() => other.close());
  const bot = home.bot("ada");
  const signIns = serverSignIns(home);
  const calls = t.mock.method(home.api, "fetch", async (method: string) => {
    if (method === "PUT") return Response.json({ ok: true });
    return Response.json({
      flow_id: "one",
      status: "authorization_required",
      authorization_url: "https://service.test/authorize?state=open",
    });
  });
  const target = { server: "service", owner: "owner" };
  const flow = await signIns.start({
    ...target,
    bot,
    returnUrl: "https://company.test/return",
    added: true,
  });
  assert.ok(flow.id);
  assert.equal(signIns.waiting(bot), 1);
  assert.deepEqual(await signIns.status(flow.id, target.owner, bot), { status: "waiting" });
  const expired = { status: "failed", reason: "expired" };
  const count = calls.mock.callCount();
  assert.deepEqual(await signIns.status(flow.id, "someone", bot), expired);
  assert.deepEqual(await signIns.status(flow.id, target.owner, other.bot("ada")), expired);
  assert.equal(await signIns.cancel(flow.id, target.owner, home.bot("bora")), null);
  const callback = { ...target, state: "open", id: flow.id, bot };
  assert.equal(await signIns.deliver({ ...callback, owner: "someone" }), "refused");
  assert.equal(await serverSignIns(other).deliver(callback), "expired");
  home.retire("ada");
  const replacement = home.bot("ada");
  assert.equal(signIns.waiting(replacement), 0);
  assert.deepEqual(await signIns.status(flow.id, target.owner, replacement), expired);
  assert.equal(await signIns.cancel(flow.id, target.owner, replacement), null);
  assert.equal(await signIns.deliver(callback), "expired");
  assert.equal(calls.mock.callCount(), count);
});
