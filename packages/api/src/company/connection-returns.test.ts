import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { mcp, type HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { testPerson } from "../access/access.fixtures";
import { connectionsRouter } from "../routers/connections";
import { enrollmentFixture } from "./enrollment.fixtures";

function provider(hub: HermesHub) {
  const code = randomUUID();
  const state = randomUUID();
  let received = 0;
  let cancelled = 0;
  hub.api.fetch = async (method, path, options) => {
    if (method === "PUT") return Response.json({ ok: true });
    if (method === "DELETE") {
      cancelled++;
      return Response.json({ ok: true });
    }
    if (path === "/api/mcp/servers")
      return Response.json({ servers: [{ name: "notes", enabled: true, auth: "oauth" }] });
    if (path === "/api/mcp/servers/notes/auth")
      return Response.json({
        flow_id: "identical",
        status: "authorization_required",
        authorization_url: `https://service.test/approve?state=${state}`,
      });
    if (path === "/api/mcp/oauth/callback/notes") {
      assert.ok(options?.query?.state === state && options.query.code === code);
      received++;
      return Response.json({ ok: true });
    }
    throw new Error("Unexpected request");
  };
  return {
    answer: { connection: "notes", code, state },
    received: () => received,
    cancelled: () => cancelled,
  };
}

test("reversed provider returns reach their original owner and binding once, even with identical flow IDs", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const first = provider(await installations.resolve());
  const other = provider(second);
  const home = connect();
  await installations.attachRemote(home);
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  const returnOrigin = "https://company.test";
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [returnOrigin],
  };
  const start = async (botId: string) => {
    const result = await call(
      connectionsRouter.connect,
      { botId, connection: "notes", returnOrigin },
      { context },
    );
    assert.ok(result.state === "signing-in");
    return result.signInId;
  };
  const local = await start(a.id);
  const remote = await start(b.id);
  assert.notEqual(local, remote);
  assert.deepEqual(
    await call(connectionsRouter.signIn, { botId: a.id, signInId: remote }, { context }),
    { state: "failed", reason: "expired" },
  );
  const stranger = { ...context, session: await testPerson(db, "stranger", { on: [a.id, b.id] }) };
  const finish = (answer: typeof first.answer) =>
    call(connectionsRouter.finishSignIn, answer, { context });
  assert.equal(
    (await call(connectionsRouter.finishSignIn, other.answer, { context: stranger })).result,
    "refused",
  );
  assert.equal((await finish({ ...other.answer, connection: "other" })).result, "expired");
  assert.equal(other.received(), 0);
  const results = await Promise.all([finish(other.answer), finish(other.answer)]);
  assert.deepEqual(results.map((r) => r.result).sort(), ["received", "used"]);
  assert.equal(other.received(), 1);
  assert.equal(first.received(), 0);
  assert.equal((await finish(first.answer)).result, "received");
  assert.equal(first.received(), 1);
  home.close();
  assert.equal(mcp.serverSignIns(second).waiting(second.bot("default")), 0);
  assert.equal(other.cancelled(), 1);
  assert.equal((await finish(other.answer)).result, "expired");
  assert.equal((await finish(first.answer)).result, "used");
  assert.equal(first.received(), 1);
});

test("a companion card cannot open the primary loopback and an interrupted return stays expired on reconnect", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const remote = provider(second);
  const home = connect();
  const id = await installations.attachRemote(home);
  const [, bot] = await roster();
  assert.ok(bot);
  const returnOrigin = "https://company.test";
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [returnOrigin],
  };
  const botId = bot.id;
  const connection = second.bot("default");
  const operationId = randomUUID();
  connection.botChatSessionId = async () => "chat";
  connection.call = async (method, params, schema) => {
    assert.equal(method, "connectors.operation.status");
    assert.equal(params.op_id, operationId);
    return schema.parse({
      op_id: operationId,
      seq: 1,
      deadline_at: Date.now() + 60_000,
      targets: [
        {
          name: "notes",
          kind: "mcp",
          action: "authorize",
          state: "pending",
          connect_url: "http://127.0.0.1:8800/start",
        },
      ],
    });
  };
  const card = await call(connectionsRouter.operation, { botId, operationId }, { context });
  assert.equal(card?.targets[0]?.signInUrl, null);
  const started = await call(
    connectionsRouter.connect,
    { botId, connection: "notes", returnOrigin },
    { context },
  );
  assert.ok(started.state === "signing-in");
  assert.equal(mcp.serverSignIns(second).waiting(connection), 1);
  await installations.disconnect(id);
  assert.equal(remote.cancelled(), 1);
  assert.equal(mcp.serverSignIns(second).waiting(connection), 0);
  await installations.attachRemote(connect(), id);
  assert.equal(
    (await call(connectionsRouter.finishSignIn, remote.answer, { context })).result,
    "expired",
  );
  assert.equal(remote.received(), 0);
});
