import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { test, type TestContext } from "node:test";
import { setTimeout } from "node:timers/promises";

import { HermesApiError, type HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";
import { z } from "zod";

import { messagingRouter } from "../routers/messaging";
import { KEPT_APART_CONFIG } from "./apart.fixtures";
import { BindingError } from "./bindings";
import { enrollmentFixture } from "./enrollment.fixtures";
import { executeMessaging, messagingAction, messagingResult } from "./messaging-actions";
import { limitEverySender } from "./sender-limits";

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
    if (path === "/api/config") return input.schema.parse(KEPT_APART_CONFIG);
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
    if (path === "/api/config") return input.schema.parse(KEPT_APART_CONFIG);
    if (method === "GET") {
      if (path === "/api/env") return input.schema.parse({});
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

test("a Bot names nobody who runs every command, and names no owner of an app set up elsewhere", async (t) => {
  const { hub, saves, save } = await withPlatform(t, mattermost);
  assert.deepEqual(await save("bot", { owner: "u1" }), { status: "ownDevice" });
  assert.deepEqual(saves, []);
  assert.deepEqual(await save("person", { owner: "u1" }), {
    ok: true,
    restart: "none",
    owners: [{ id: "u1", named: true }],
  });
  const mixed = { op: "savePlatform", platform: "telegram", actor: "person", owner: "4242" };
  assert.deepEqual(
    await executeMessaging(hub, "default", messagingAction.parse({ ...mixed, enabled: true })),
    { op: "savePlatform", result: { status: "notListed" } },
  );
});

test("a name is taken back at once, and with the person who may write no more", async (t) => {
  const { second } = await enrollmentFixture(t);
  const calls: string[] = [];
  let extra: unknown = { allow_admin_from: ["u1", "u2"], group_allow_admin_from: ["u1"] };
  const wrote = z.object({
    config: z.object({ platforms: z.record(z.string(), z.object({ extra: z.unknown() })) }),
  });
  second.api.request = async (method, path, input) => {
    calls.push(`${method} ${path}`);
    if (path === "/api/config" && method === "GET")
      return input.schema.parse({ platforms: { mattermost: { extra } } });
    if (path === "/api/env") return input.schema.parse({});
    if (path === "/api/config") extra = wrote.parse(input.body).config.platforms.mattermost?.extra;
    if (path === "/api/messaging/platforms")
      return input.schema.parse({
        platforms: [{ ...mattermost, enabled: true, configured: true, gateway_running: true }],
      });
    return input.schema.parse({ ok: true, gateway_running: true });
  };
  const run = (action: Record<string, unknown>) =>
    executeMessaging(
      second,
      "default",
      messagingAction.parse({ platform: "mattermost", ...action }),
    );
  const owners = async (canManage: boolean) => {
    const reply = await executeMessaging(second, "default", { op: "overview", canManage });
    return reply.op === "overview" ? reply.overview.owners : null;
  };
  assert.deepEqual(await owners(true), { mattermost: ["u1", "u2"] });
  assert.deepEqual(await owners(false), {}, "a member reads no ids");
  const remove = { op: "savePlatform", removeOwner: "u1" };
  assert.deepEqual(await run({ ...remove, actor: "bot" }), {
    op: "savePlatform",
    result: { status: "ownDevice" },
  });
  calls.length = 0;
  await run({ ...remove, actor: "person" });
  assert.ok(calls.includes("POST /api/gateway/restart"), "the running gateway knew the old list");
  assert.deepEqual(await owners(true), { mattermost: ["u2"] });
  assert.deepEqual(await run({ op: "revoke", userId: "u2" }), {
    op: "revoke",
    ok: true,
    owners: [{ id: "u2", named: false }],
  });
  assert.deepEqual(await owners(true), {});
});

test("the senders of every home are limited once, and a computer that was away when it connects", async (t) => {
  const { db, installations, connect, roster, second } = await enrollmentFixture(t);
  const limited: string[] = [];
  const fake = (name: string): HermesHub["api"]["request"] => {
    return async (method, path, input) => {
      if (method === "PUT") limited.push(name);
      if (path === "/api/config") return input.schema.parse({ ok: true });
      const card = { id: "slack", enabled: true, configured: true, gateway_running: true };
      return input.schema.parse({ platforms: [card, { ...card, id: "sms", enabled: false }] });
    };
  };
  (await installations.resolve()).api.request = fake("first");
  second.api.request = fake("second");
  const lines: string[] = [];
  const source = { db, installations, hermes: installations.resolve };
  const link = connect();
  const id = await installations.attachRemote(link);
  await roster();
  link.close();
  t.after(limitEverySender(source, (line) => lines.push(line)));
  const until = async (count: number) => {
    for (let tries = 0; limited.length < count && tries < 100; tries++) await setTimeout(20);
  };
  await until(1);
  await setTimeout(50);
  assert.deepEqual(limited, ["first"]);
  assert.equal(lines.length, 1);
  await installations.attachRemote(connect(), id);
  await until(2);
  assert.deepEqual(limited, ["first", "second"]);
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
  const action = messagingAction.parse({ ...change, actor: "person", apart: true });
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

/** A Hermes with one platform's card, keeping what each save sends it. */
async function withPlatform(t: TestContext, card: Record<string, unknown>) {
  const { second } = await enrollmentFixture(t);
  const saves: { env: unknown; clear_env: unknown; enabled?: unknown }[] = [];
  second.api.request = async (method, path, input) => {
    if (path === "/api/config") return input.schema.parse({ ok: true });
    if (method === "PUT") {
      saves.push(input.body as (typeof saves)[number]);
      return input.schema.parse({ ok: true, hot_served: true });
    }
    if (path === "/api/pairing")
      return input.schema.parse({
        pending: [
          { platform: card.id, request_id: "0123456789abcdef", user_id: "someone", age_minutes: 1 },
        ],
        approved: [],
      });
    if (path === "/api/status") return input.schema.parse({ gateway_running: true });
    return input.schema.parse({
      platforms: [{ enabled: false, configured: true, gateway_running: true, ...card }],
    });
  };
  const save = async (actor: "person" | "bot", change: Record<string, unknown>) => {
    const action = { op: "savePlatform", platform: card.id, actor, apart: true, ...change };
    const reply = await executeMessaging(second, "default", messagingAction.parse(action));
    assert.ok(reply.op === "savePlatform");
    return reply.result;
  };
  return { hub: second, saves, save };
}

const mattermost = {
  id: "mattermost",
  env_vars: [
    { key: "MATTERMOST_URL", required: true, is_set: true },
    { key: "MATTERMOST_TOKEN", required: true, is_set: true, is_password: true },
    { key: "MATTERMOST_ALLOWED_USERS", is_set: true, is_list: true },
    { key: "MATTERMOST_HOME_CHANNEL", is_set: false },
  ],
};

test("a Bot sets where it posts, and never an address, who is let in or a credential", async (t) => {
  const { saves, save } = await withPlatform(t, mattermost);
  const closed = {
    MATTERMOST_URL: "https://chat.example.test",
    MATTERMOST_ALLOWED_USERS: "*",
    MATTERMOST_TOKEN: randomUUID(),
  };
  assert.deepEqual(
    await save("bot", { values: { ...closed, MATTERMOST_HOME_CHANNEL: "town-square" } }),
    { status: "secret", keys: Object.keys(closed) },
  );
  assert.equal(saves.length, 0);
  for (const key of ["MATTERMOST_URL", "MATTERMOST_ALLOWED_USERS"])
    assert.deepEqual(await save("bot", { clear: [key] }), { status: "ownDevice" });
  assert.equal(saves.length, 0);
  // A link is still only a place to post, so the saved token stays.
  const values = { MATTERMOST_HOME_CHANNEL: "https://chat.example.test/town-square" };
  assert.deepEqual(await save("bot", { values }), { ok: true, restart: "none" });
  await save("bot", { clear: ["MATTERMOST_TOKEN"] });
  assert.deepEqual(
    saves.map((each) => [each.env, each.clear_env]),
    [
      [values, []],
      [{}, ["MATTERMOST_TOKEN"]],
    ],
  );
});

test("a new address is refused until the change gives the saved credential again or removes it", async (t) => {
  const { saves, save } = await withPlatform(t, mattermost);
  const url = { MATTERMOST_URL: "https://chat.example.test" };
  for (const change of [{ values: url }, { clear: ["MATTERMOST_URL"] }]) {
    const refused = await save("person", change);
    assert.ok("ok" in refused && !refused.ok && refused.field === "MATTERMOST_TOKEN");
  }
  assert.deepEqual(saves, []);
  await save("person", { values: { ...url, MATTERMOST_TOKEN: randomUUID() } });
  await save("person", { values: url, clear: ["MATTERMOST_TOKEN"] });
  await save("person", { values: { MATTERMOST_ALLOWED_USERS: "u1" } });
  assert.equal(saves.length, 3);

  const mail = await withPlatform(t, {
    id: "email",
    env_vars: [
      { key: "EMAIL_PASSWORD", is_set: true, is_password: true },
      { key: "EMAIL_SMTP_PORT", is_set: true },
    ],
  });
  await mail.save("person", { values: { EMAIL_SMTP_PORT: "465" } });
  assert.deepEqual(mail.saves[0]?.clear_env, []);
});

/** An email account whose mail server's name Novogent's plugin finds, or does not. */
async function withMail(t: TestContext, name: string | null) {
  const mail = await withPlatform(t, { id: "email", enabled: true });
  const request = mail.hub.api.request.bind(mail.hub.api);
  const searches: unknown[] = [];
  mail.hub.api.request = async (method, path, input) => {
    if (path === "/api/plugins/novogent/email/receiver") {
      searches.push((input.body as { search: unknown }).search);
      return input.schema.parse({ state: name ? "found" : "missing", name });
    }
    if (path === "/api/messaging/platforms/email/test")
      return input.schema.parse({ ok: true, state: "connected", auth_posture: "allowlist" });
    return request(method, path, input);
  };
  const check = async () => {
    const action = { op: "check", channel: "email", canManage: true };
    const reply = await executeMessaging(mail.hub, "default", messagingAction.parse(action));
    assert.ok(reply.op === "check");
    return reply.verdict;
  };
  return { ...mail, searches, check };
}

test("a saved email account gets its mail server's name, without which Hermes drops every mail", async (t) => {
  const { saves, save, searches, check } = await withMail(t, "mx.example.test");
  const values = { EMAIL_ADDRESS: "bot@example.test", EMAIL_PASSWORD: randomUUID() };
  assert.deepEqual(await save("person", { values }), { ok: true, restart: "none" });
  assert.deepEqual(searches, ["again"], "a new address can be behind another server");
  assert.deepEqual(saves.at(-1)?.env, { EMAIL_AUTHSERV_ID: "mx.example.test" });
  assert.equal(await check(), "listed");
});

test("an email account whose mail server is not known yet says that no mail gets through", async (t) => {
  const { saves, save, check } = await withMail(t, null);
  await save("person", { values: { EMAIL_IMAP_HOST: "imap.example.test" } });
  assert.deepEqual(saves.at(-1)?.clear_env, ["EMAIL_AUTHSERV_ID"], "the old server's name goes");
  assert.equal(await check(), "senders_unknown");
});

test("a change that lets somebody in writes nothing until the Bot keeps its people apart", async (t) => {
  const outcome = async (card: Record<string, unknown>, change: Record<string, unknown>) => {
    const { saves, save } = await withPlatform(t, { ...mattermost, ...card });
    const result = await save("person", { apart: false, ...change });
    const asked = "status" in result && result.status === "letsIn";
    assert.equal(saves.length, asked ? 0 : 1);
    return asked;
  };
  const people = { values: { MATTERMOST_ALLOWED_USERS: "u2" } };
  const token = { values: { MATTERMOST_TOKEN: randomUUID() } };
  const missing = {
    configured: false,
    env_vars: mattermost.env_vars.map((field) =>
      field.is_password ? { ...field, is_set: false } : field,
    ),
  };
  assert.equal(await outcome({}, { enabled: true }), true);
  assert.equal(await outcome({ enabled: true }, people), true);
  assert.equal(await outcome({ enabled: true }, { clear: ["MATTERMOST_ALLOWED_USERS"] }), true);
  assert.equal(await outcome(missing, token), true, "the last credential turns it on");

  assert.equal(await outcome({}, people), false, "it was switched off");
  assert.equal(await outcome(missing, people), false, "it still lacks its token");
  assert.equal(await outcome({ enabled: true }, { enabled: false, ...people }), false);
  assert.equal(await outcome({ enabled: true }, { clear: ["MATTERMOST_TOKEN"] }), false);
  assert.equal(
    await outcome({ enabled: true }, { values: { MATTERMOST_HOME_CHANNEL: "town-square" } }),
    false,
  );
  assert.equal(await outcome({ enabled: true }, { owner: "u1" }), false);
});

test("A2A is on only with a token", async (t) => {
  const a2a = (set: boolean) => ({
    id: "a2a",
    env_vars: [
      { key: "A2A_BEARER_TOKEN", is_password: true, is_set: set },
      { key: "A2A_AGENT_NAME", is_set: false },
    ],
  });
  const bare = await withPlatform(t, a2a(false));
  const refused = await bare.save("person", { enabled: true });
  assert.ok("ok" in refused && !refused.ok && refused.field === "A2A_BEARER_TOKEN");
  assert.deepEqual(bare.saves, []);
  await bare.save("person", { enabled: true, values: { A2A_BEARER_TOKEN: randomUUID() } });
  await bare.save("person", { enabled: false });
  assert.equal(bare.saves.length, 2);

  const { saves, save } = await withPlatform(t, { ...a2a(true), enabled: true });
  assert.ok(!("status" in (await save("bot", { enabled: true }))));
  assert.equal(saves.length, 1);
  const cleared = await save("person", { clear: ["A2A_BEARER_TOKEN"] });
  assert.ok("ok" in cleared && !cleared.ok);
  assert.equal(saves.length, 1);
});

test("IRC and ntfy are neither set up nor let anyone in, and one that is on is turned off", async (t) => {
  const irc = {
    id: "irc",
    enabled: true,
    env_vars: [{ key: "IRC_ALLOWED_USERS", is_set: true, is_list: true, value: "nick" }],
  };
  const { hub, saves, save } = await withPlatform(t, irc);
  const run = (action: Record<string, unknown>) =>
    executeMessaging(hub, "default", messagingAction.parse(action));
  assert.deepEqual(await save("person", { values: { IRC_ALLOWED_USERS: "*" } }), {
    status: "notListed",
  });
  assert.deepEqual(await run({ op: "requests" }), { op: "requests", pending: [] });
  assert.deepEqual(await run({ op: "allow", platform: "irc", requestId: "0123456789abcdef" }), {
    op: "allow",
    ok: false,
  });
  assert.deepEqual(saves, []);
  const shown = await run({ op: "overview", canManage: true });
  assert.ok(shown.op === "overview");
  assert.deepEqual(
    shown.overview.platforms.map(({ id, fields }) => [id, fields]),
    [["irc", []]],
  );
  assert.deepEqual(await save("person", { enabled: false }), { ok: true, restart: "none" });

  const off = await withPlatform(t, { ...irc, id: "ntfy", enabled: false });
  const hidden = await executeMessaging(off.hub, "default", { op: "overview", canManage: true });
  assert.ok(hidden.op === "overview" && hidden.overview.platforms.length === 0);
});
