import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";

import { HermesApiError, type HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";

import { messagingRouter } from "../routers/messaging";
import { BindingError } from "./bindings";
import { enrollmentFixture } from "./enrollment.fixtures";
import { executeMessaging, messagingAction, messagingResult } from "./messaging-actions";

async function namesakes(t: TestContext) {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const first = await installations.resolve();
  const link = connect();
  await installations.attachRemote(link);
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  const context = {
    db,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
    session: owner,
  };
  return { first, second, link, local: a.id, remote: b.id, as: { context } };
}

function waitingOn(hub: HermesHub, requestId: string, age: number) {
  const userId = randomUUID();
  const writes: unknown[] = [];
  hub.api.request = async (method, path, input) => {
    if (method === "POST") {
      writes.push({ path, body: input.body });
      return input.schema.parse({ ok: true });
    }
    assert.equal(path, "/api/pairing");
    assert.equal(input.profile, "default");
    return input.schema.parse({
      pending: [{ platform: "telegram", request_id: requestId, user_id: userId, age_minutes: age }],
      approved: [],
    });
  };
  return { writes, userId };
}

test("matching access request IDs stay separate and a disconnected Bot is reported offline", async (t) => {
  const { first, second, link, local, remote, as } = await namesakes(t);
  const requestId = randomBytes(8).toString("hex");
  const a = waitingOn(first, requestId, 5);
  const b = waitingOn(second, requestId, 1);
  const list = () => call(messagingRouter.requests, undefined, as);
  const requests = await list();
  assert.deepEqual(requests.offline, []);
  assert.deepEqual(
    requests.requests.map((row) => [row.botId, row.userId]),
    [
      [remote, b.userId],
      [local, a.userId],
    ],
  );

  const request = { botId: remote, platform: "telegram", requestId };
  await call(messagingRouter.dismiss, request, as);
  assert.deepEqual((await call(messagingRouter.people, { botId: remote }, as)).pending, []);
  assert.deepEqual(
    (await list()).requests.map((row) => row.botId),
    [local],
  );
  await call(messagingRouter.allow, { ...request, botId: local }, as);
  await call(messagingRouter.revoke, { botId: remote, platform: "telegram", userId: b.userId }, as);
  assert.deepEqual(a.writes, [
    {
      path: "/api/pairing/approve",
      body: { platform: "telegram", request_id: requestId, profile: "default" },
    },
  ]);
  assert.deepEqual(b.writes, [
    {
      path: "/api/pairing/revoke",
      body: { platform: "telegram", user_id: b.userId, profile: "default" },
    },
  ]);
  link.close();
  const after = await list();
  assert.deepEqual(after.offline, [remote]);
  assert.deepEqual(
    after.requests.map((row) => row.botId),
    [local],
  );
  await assert.rejects(call(messagingRouter.allow, request, as));
  assert.equal(a.writes.length, 1);
});

function onStandby(hub: HermesHub) {
  const changes: string[] = [];
  hub.bot("default").call = async (method, _params, schema) => {
    assert.equal(method, "profiles.list");
    return schema.parse({ profiles: [] });
  };
  hub.api.request = async (method, path, input) => {
    assert.equal(input.profile, "default");
    if (method === "GET") {
      if (path === "/api/status") return input.schema.parse({ gateway_running: true });
      assert.equal(path, "/api/messaging/platforms");
      return input.schema.parse({
        platforms: [
          {
            id: "slack",
            enabled: true,
            configured: true,
            gateway_running: true,
            state: "pending_restart",
          },
        ],
      });
    }
    changes.push(path);
    return input.schema.parse({ ok: true, hot_served: false });
  };
  return changes;
}

test("a save and a restart affect only the selected namesake's gateway", async (t) => {
  const { first, second, local, remote, as } = await namesakes(t);
  const localChanges = onStandby(first);
  const remoteChanges = onStandby(second);
  const needsRestart = async (botId: string) =>
    (await call(messagingRouter.overview, { botId }, as)).restartNeeded;
  const change = await call(
    messagingRouter.savePlatform,
    { botId: remote, platform: "slack", enabled: true },
    as,
  );
  assert.deepEqual(change, { ok: true, restart: "needed" });
  assert.equal(await needsRestart(remote), true);
  assert.equal(await needsRestart(local), false);
  await call(messagingRouter.restartGateway, { botId: remote }, as);
  assert.equal(await needsRestart(remote), false);
  assert.deepEqual(remoteChanges, ["/api/messaging/platforms/slack", "/api/gateway/restart"]);
  assert.deepEqual(localChanges, []);
});

test("messaging rejects a redirect, refuses unknown Bot fields, and hides refused values", async (t) => {
  const { second } = await enrollmentFixture(t);
  const marker = randomUUID();
  const change = {
    op: "savePlatform",
    platform: "slack",
    values: { SLACK_BOT_TOKEN: marker },
    clear: [],
  } as const;
  const action = messagingAction.parse({ ...change, actor: "person" });
  assert.equal(messagingAction.safeParse({ ...action, profile: "other" }).success, false);
  let writes = 0;
  second.api.request = async (method, _path, input) => {
    if (method === "GET") return input.schema.parse({ platforms: [] });
    writes++;
    throw new HermesApiError("Refused", 400, `Invalid value ${marker}`);
  };
  assert.deepEqual(
    await executeMessaging(second, "default", messagingAction.parse({ ...change, actor: "bot" })),
    {
      op: "savePlatform",
      result: { status: "secret", keys: ["SLACK_BOT_TOKEN"] },
    },
  );
  assert.equal(writes, 0);
  const reply = await executeMessaging(second, "default", action);
  assert.equal(writes, 1);
  assert.ok(reply.op === "savePlatform" && "ok" in reply.result && !reply.result.ok);
  assert.equal(reply.result.field, "SLACK_BOT_TOKEN");
  assert.ok(!JSON.stringify(reply).includes(marker));
  assert.equal(messagingResult.safeParse({ ...reply, token: marker }).success, false);

  const lifetime = new AbortController();
  second.api.request = async (_method, _path, input) => {
    writes++;
    lifetime.abort();
    return input.schema.parse({ ok: true, hot_served: false });
  };
  await assert.rejects(
    executeMessaging(
      second,
      "default",
      messagingAction.parse({ ...action, enabled: false }),
      lifetime.signal,
    ),
    (error: unknown) => error instanceof BindingError && error.reason === "changed",
  );
  assert.equal(writes, 2, "a lost connection prevents the follow-up restart");
});
