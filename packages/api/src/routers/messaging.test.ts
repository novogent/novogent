import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createInvitation } from "@novogent/auth/invitations";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { testGrant } from "../access/access.fixtures";
import { runAction } from "../bot-calls";
import { KEPT_APART_CONFIG } from "../company/apart.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { accountPerson } from "../company/messaging-accounts";
import type { Context } from "../context";
import { appRouter } from "./index";

// The messaging procedures through the real HermesHub and HermesApi, against a stand-in `hermes`
// executable that answers the HTTP API host's messaging and pairing routes the way the development
// Hermes (0.23.4) does, and records every request it gets. Nothing reaches Telegram or WhatsApp.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

const FAKE_HERMES = `#!/usr/bin/env node
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
const routes = JSON.parse(process.env.HERMES_FAKE_ROUTES ?? "{}");
const server = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    const url = new URL(request.url, "http://hermes");
    const key = request.method + " " + url.pathname;
    appendFileSync(process.env.HERMES_FAKE_LOG, JSON.stringify({
      key,
      query: Object.fromEntries(url.searchParams),
      body: body ? JSON.parse(body) : null,
    }) + "\\n");
    const answers = [routes[key] ?? { status: 404, body: { detail: "Not Found" } }].flat();
    const answer = answers.find((a) => Object.entries(a.when ?? {}).every(([k, v]) => url.searchParams.get(k) === v));
    response.writeHead(answer?.status ?? 200, { "content-type": "application/json" });
    response.end(JSON.stringify(answer?.body ?? null));
  });
});
server.listen(0, "127.0.0.1", () => console.log("HERMES_BACKEND_READY port=" + server.address().port));
process.on("SIGTERM", () => process.exit(0));
`;

interface Answer {
  status?: number;
  body: unknown;
  when?: Record<string, string>;
}
type Routes = Record<string, Answer | Answer[]>;
const loggedSchema = z.object({
  key: z.string(),
  query: z.record(z.string(), z.string()),
  body: z.unknown(),
});

const dir = mkdtempSync(join(tmpdir(), "novogent-messaging-"));
const bin = join(dir, "hermes.mjs");
writeFileSync(bin, FAKE_HERMES);
chmodSync(bin, 0o755);
after(() => rmSync(dir, { recursive: true, force: true }));

let store: TestDatabase;
let auth: ReturnType<typeof createAuth>;
let hubs: HermesHub[] = [];
let logs = 0;

beforeEach(() => {
  store = createTestDatabase();
  auth = createAuth(env, store.db);
});
afterEach(() => {
  for (const hub of hubs) hub.close();
  hubs = [];
  store.close();
});

async function fakeHermes(routes: Routes) {
  const log = join(dir, `requests-${(logs += 1)}.jsonl`);
  writeFileSync(log, "");
  process.env.HERMES_FAKE_ROUTES = JSON.stringify({
    "GET /api/config": { body: KEPT_APART_CONFIG },
    "PUT /api/config": { body: { ok: true } },
    "GET /api/env": { body: {} },
    ...routes,
  });
  process.env.HERMES_FAKE_LOG = log;
  const hub = new HermesHub({ install: { bin, agentDir: dir } });
  hubs.push(hub);
  await bindTestProfiles(store.db, hub, ["default", "bora"]);
  const requests = () =>
    readFileSync(log, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => loggedSchema.parse(JSON.parse(line)));
  return { hub, requests, bora: botIdOf(hub, "bora"), main: botIdOf(hub, "default") };
}

function context(session: Session, hub: HermesHub): Context {
  return { session, db: store.db, hermes: () => Promise.resolve(hub), trustedOrigins: [] };
}

async function signUp(invitation?: string): Promise<Session> {
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.CORS_ORIGIN },
      body: JSON.stringify({
        name: "Test person",
        email: `person-${randomBytes(6).toString("hex")}@example.test`,
        password: randomBytes(18).toString("base64url"),
        invitation,
      }),
    }),
  );
  assert.equal(response.status, 200);
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
  const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.ok(session);
  return session;
}

async function ownerAndMember() {
  const owner = await signUp();
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  return { owner, member: await signUp(token) };
}

const refusedWith = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

const platform = (id: string, change: Record<string, unknown> = {}) => ({
  id,
  name: id,
  description: "",
  docs_url: "",
  enabled: false,
  configured: false,
  gateway_running: true,
  state: "disabled",
  error_code: null,
  error_message: null,
  updated_at: null,
  home_channel: null,
  env_vars: [
    {
      key: "TELEGRAM_BOT_TOKEN",
      required: true,
      is_set: true,
      redacted_value: "1234…abcd",
      value: null,
      is_password: true,
    },
  ],
  disabled_by_relay: false,
  relay_fronted: false,
  relay_exclusive: false,
  ingress_url: null,
  ...change,
});

const until = async <T>(read: () => Promise<T>, done: (value: T) => boolean, ms = 10_000) => {
  const end = Date.now() + ms;
  for (;;) {
    const value = await read();
    if (done(value) || Date.now() > end) return value;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
};

test("the overview says how each channel stands, in Novogent's words and without credentials", async () => {
  const { owner, member } = await ownerAndMember();
  const { hub, bora } = await fakeHermes({
    "GET /api/messaging/platforms": {
      body: {
        env_path: "/somewhere/.env",
        platforms: [
          platform("telegram", { enabled: true, configured: true, state: "connected" }),
          // A linked WhatsApp on a Bot other than the main one reads "not configured".
          platform("whatsapp", {
            enabled: true,
            state: "not_configured",
            whatsapp_setup: { mode: "bot", allowed_users_set: false, home_channel_set: false },
          }),
          platform("discord", {
            name: "Discord",
            docs_url: "https://discord.com/developers/docs",
            enabled: true,
            configured: true,
            state: "fatal",
            error_message: "Improper token has been passed.",
            env_vars: [
              {
                key: "DISCORD_BOT_TOKEN",
                required: true,
                is_set: true,
                redacted_value: "«redacted:1234...abcd»",
                value: null,
                prompt: "Discord bot token",
                url: "javascript:alert(1)",
                is_password: true,
                is_list: false,
              },
              {
                key: "DISCORD_ALLOWED_USERS",
                required: false,
                is_set: true,
                redacted_value: "«redacted:4242»",
                value: "4242",
                prompt: "Allowed user IDs",
                is_password: false,
                is_list: true,
                advanced: false,
              },
            ],
          }),
          platform("api_server"),
          platform("relay"),
          platform("webhook"),
        ],
      },
    },
    "GET /api/status": {
      body: { gateway_running: true, gateway_platforms: { whatsapp: { state: "retrying" } } },
    },
  });
  await testGrant(store.db, member.user.id, bora, "manage");
  const overview = await call(
    appRouter.messaging.overview,
    { botId: bora },
    { context: context(owner, hub) },
  );
  assert.deepEqual(overview, {
    canManage: true,
    gateway: "running",
    restartNeeded: false,
    channels: {
      telegram: {
        state: "on",
        problem: null,
        shared: false,
        username: null,
        mode: null,
        account: null,
      },
      whatsapp: {
        state: "starting",
        problem: null,
        shared: false,
        username: null,
        mode: "spare",
        account: null,
      },
    },
    platforms: [
      {
        id: "discord",
        name: "Discord",
        description: "",
        guide: "https://discord.com/developers/docs",
        state: "problem",
        problem: "not_answering",
        configured: true,
        shared: false,
        hermesSays: "Improper token has been passed.",
        homeChannel: null,
        fields: [
          {
            key: "DISCORD_BOT_TOKEN",
            label: "Discord bot token",
            description: "",
            help: "",
            url: null,
            required: true,
            set: true,
            secret: true,
            list: false,
            advanced: false,
            value: null,
          },
          {
            key: "DISCORD_ALLOWED_USERS",
            label: "Allowed user IDs",
            description: "",
            help: "",
            url: null,
            required: false,
            set: true,
            secret: false,
            list: true,
            advanced: false,
            value: "4242",
          },
        ],
      },
    ],
    // Discord drops strangers by itself, and a linked WhatsApp has no rule for its groups.
    rules: {
      telegram: { mention: false, free: [], allowed: [], together: false, strangers: "pair" },
      whatsapp: { strangers: "pair" },
      discord: { mention: true, free: [], allowed: [], together: false },
    },
    owners: {},
    accounts: {},
    provesSender: ["telegram", "whatsapp", "whatsapp_cloud", "discord", "slack", "signal"],
  });
  assert.doesNotMatch(JSON.stringify(overview), /1234|redacted|\.env/);
  const asMember = await call(
    appRouter.messaging.overview,
    { botId: bora },
    { context: context(member, hub) },
  );
  assert.equal(asMember.canManage, false);
  assert.deepEqual(asMember.platforms[0]?.fields, [], "a member sees no settings");
  assert.deepEqual(asMember.rules, {}, "a member reads no channel ids");
});

/** A Hermes with Mattermost on, that keeps what is written to each profile's config and .env. */
async function withRules() {
  const { hub, bora } = await fakeHermes({});
  const extra: Record<string, Record<string, unknown>> = {};
  const top: Record<string, unknown> = {};
  const env = new Set(["MATTERMOST_REQUIRE_MENTION"]);
  const calls: string[] = [];
  const written = z.object({
    config: z.looseObject({
      platforms: z
        .object({ mattermost: z.object({ extra: z.record(z.string(), z.unknown()) }) })
        .optional(),
    }),
  });
  hub.api.request = async (method, path, input) => {
    if (method !== "GET") calls.push(`${method} ${path} ${input.profile ?? ""}`);
    const profile = input.profile ?? "";
    if (path === "/api/config" && method === "PUT") {
      const { platforms, ...rest } = written.parse(input.body).config;
      extra[profile] = { ...extra[profile], ...platforms?.mattermost.extra };
      Object.assign(top, rest);
    }
    if (path === "/api/config" && method === "GET")
      return input.schema.parse({
        ...KEPT_APART_CONFIG,
        ...(profile === "default" ? top : {}),
        platforms: { mattermost: { extra: extra[profile] ?? {} } },
      });
    if (path === "/api/env" && method === "DELETE")
      env.delete(z.object({ key: z.string() }).parse(input.body).key);
    if (path === "/api/env")
      return input.schema.parse(Object.fromEntries([...env].map((key) => [key, { is_set: true }])));
    if (path === "/api/messaging/platforms")
      return input.schema.parse({
        platforms: [platform("mattermost", { enabled: true, configured: true, env_vars: [] })],
      });
    return input.schema.parse({ ok: true, hot_served: true, gateway_running: true });
  };
  return { hub, channel: { botId: bora, platform: "mattermost" }, calls };
}

test("an owner sets when a Bot answers in an app's channels, and the change is recorded and undone", async () => {
  const owner = await signUp();
  const { hub, channel, calls } = await withRules();
  const as = { context: context(owner, hub) };
  const rules = async () =>
    (await call(appRouter.messaging.overview, { botId: channel.botId }, as)).rules.mattermost;
  const save = (change: Record<string, unknown>) =>
    call(appRouter.messaging.savePlatform, { ...channel, rules: change }, as);
  assert.equal((await rules())?.mention, null, "a value in .env is not shown");

  await save({ mention: false, free: ["town-square"] });
  assert.deepEqual(await rules(), {
    mention: false,
    free: ["town-square"],
    allowed: [],
    together: false,
    strangers: "pair",
  });
  assert.ok(calls.includes("DELETE /api/env bora"), "the variable would have won over the choice");
  assert.ok(!calls.some((each) => each.includes("restart")));

  await save({ strangers: "decline", together: true });
  assert.equal((await rules())?.strangers, "decline");
  assert.equal((await rules())?.together, true);
  assert.ok(calls.includes("PUT /api/config default"), "the gateway reads these on the main Bot");
  assert.ok(calls.some((each) => each.startsWith("POST /api/gateway/restart")));

  const { entries } = await call(appRouter.company.audit, { subjects: ["hermesSetting"] }, as);
  const free = entries.find(
    (entry) => entry.subject === "hermesSetting" && entry.key === "messaging.mattermost.free",
  );
  assert.ok(free);
  await call(appRouter.company.undo, { id: free.id }, as);
  assert.deepEqual((await rules())?.free, []);
});

test("a member changes no rule, a Bot only when it answers unasked, and a missing rule is refused", async () => {
  const { owner, member } = await ownerAndMember();
  const { hub, channel } = await withRules();
  const save = (session: Session, rules: Record<string, unknown>) =>
    call(
      appRouter.messaging.savePlatform,
      { ...channel, rules },
      { context: context(session, hub) },
    );
  await testGrant(store.db, member.user.id, channel.botId, "manage");
  await assert.rejects(save(member, { mention: true }), refusedWith("FORBIDDEN"));
  await testGrant(store.db, owner.user.id, channel.botId, "message");
  const asBot = (rules: Record<string, unknown>) =>
    runAction(
      context(owner, hub),
      { profile: channel.botId, person: owner.user },
      { action: "messaging.savePlatform", input: { ...channel, rules } },
    );
  await assert.rejects(asBot({ strangers: "pair" }), /own device/);
  await asBot({ mention: true });
  await assert.rejects(
    call(
      appRouter.messaging.savePlatform,
      { ...channel, platform: "whatsapp", rules: { mention: true } },
      { context: context(owner, hub) },
    ),
    refusedWith("BAD_REQUEST"),
  );
});

test("only the superadmin sets channels up and decides who gets in; a member sees no code", async () => {
  const { member } = await ownerAndMember();
  const { hub, requests, bora } = await fakeHermes({});
  await testGrant(store.db, member.user.id, bora, "manage");
  const as = { context: context(member, hub) };
  await assert.rejects(
    call(appRouter.messaging.telegramStart, { botId: bora, name: "Bora" }, as),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(
    call(appRouter.messaging.whatsAppStart, { botId: bora, mode: "spare" }, as),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(
    call(
      appRouter.messaging.allow,
      { botId: bora, platform: "whatsapp", requestId: "0123456789abcdef" },
      as,
    ),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(call(appRouter.messaging.requests, undefined, as), refusedWith("FORBIDDEN"));
  await assert.rejects(
    call(appRouter.messaging.turnOff, { botId: bora, channel: "telegram" }, as),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(
    call(appRouter.messaging.restartGateway, { botId: bora }, as),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(
    call(appRouter.messaging.savePlatform, { botId: bora, platform: "slack", enabled: false }, as),
    refusedWith("FORBIDDEN"),
  );
  assert.deepEqual(await call(appRouter.messaging.setups, { botId: bora }, as), {
    telegram: null,
    whatsapp: null,
  });
  assert.deepEqual(requests(), [], "nothing reached Hermes");
});

test("a Telegram code is seen through by the server: Hermes saves the bot for its maker only", async () => {
  const owner = await signUp();
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const { hub, requests, bora } = await fakeHermes({
    "POST /api/messaging/telegram/onboarding/start": {
      body: {
        pairing_id: "pair-1",
        suggested_username: "bora_bot",
        deep_link: "https://t.me/setup_bot?start=pair-1",
        qr_payload: "https://t.me/setup_bot?start=pair-1",
        expires_at: expiresAt,
      },
    },
    "GET /api/messaging/telegram/onboarding/pair-1": {
      body: {
        status: "ready",
        bot_username: "bora_bot",
        owner_user_id: "4242",
        expires_at: expiresAt,
      },
    },
    "POST /api/messaging/telegram/onboarding/pair-1/apply": {
      body: {
        ok: true,
        platform: "telegram",
        bot_username: "bora_bot",
        needs_restart: true,
        restart_started: false,
        restart_busy: true,
      },
    },
    "GET /api/messaging/platforms": {
      body: {
        platforms: [
          platform("telegram", { enabled: true, configured: true, state: "pending_restart" }),
        ],
      },
    },
    "GET /api/status": { body: { gateway_running: true, gateway_platforms: {} } },
  });
  const as = { context: context(owner, hub) };
  const started = await call(appRouter.messaging.telegramStart, { botId: bora, name: "Bora" }, as);
  assert.ok(started.ok);
  assert.equal(started.setup.phase, "waiting");
  assert.equal(started.setup.qr, "https://t.me/setup_bot?start=pair-1");

  const settled = await until(
    () => call(appRouter.messaging.setups, { botId: bora }, as),
    (setups) => setups.telegram?.phase === "done",
  );
  assert.equal(settled.telegram?.phase, "done");
  assert.equal(settled.telegram?.username, "bora_bot");
  assert.equal(settled.telegram?.restart, "needed");
  const apply = requests().find((r) => r.key.endsWith("/pair-1/apply"));
  assert.deepEqual(apply?.body, { allowed_user_ids: ["4242"], profile: "bora" });
  assert.equal(apply?.query.profile, "bora");

  // Hermes did not restart messaging (a Bot was busy): the page offers the restart.
  const overview = await call(appRouter.messaging.overview, { botId: bora }, as);
  assert.equal(overview.restartNeeded, true);
});

test("a pasted bot token goes to Hermes only and never comes back", async () => {
  const owner = await signUp();
  const token = `123456789:${randomBytes(24).toString("base64url")}`;
  const { hub, requests, bora, main } = await fakeHermes({
    "PUT /api/messaging/platforms/telegram": [
      { when: { profile: "default" }, status: 400, body: { detail: "That is not a token" } },
      { body: { ok: true, platform: "telegram", hot_served: false } },
    ],
  });
  const as = { context: context(owner, hub) };
  const result = await call(appRouter.messaging.telegramLink, { botId: bora, token }, as);
  assert.deepEqual(result, { ok: true, restart: "needed" });
  assert.doesNotMatch(JSON.stringify(result), new RegExp(token.split(":")[1] ?? ""));
  const put = requests().find((r) => r.key === "PUT /api/messaging/platforms/telegram");
  assert.deepEqual(put?.body, {
    enabled: true,
    env: { TELEGRAM_BOT_TOKEN: token },
    clear_env: ["TELEGRAM_ALLOWED_USERS"],
    profile: "bora",
  });
  const rotated = `123456789:${randomBytes(24).toString("base64url")}`;
  await assert.rejects(
    call(appRouter.messaging.telegramLink, { botId: main, token: rotated }, as),
    refusedWith("CONFLICT"),
  );
  assert.equal(
    requests().filter((r) => r.key === "PUT /api/messaging/platforms/telegram").length,
    1,
  );
  const other = `987654321:${randomBytes(24).toString("base64url")}`;
  assert.deepEqual(
    await call(appRouter.messaging.telegramLink, { botId: main, token: other }, as),
    {
      ok: false,
      reason: "refused",
    },
  );
  await assert.rejects(
    call(appRouter.messaging.telegramLink, { botId: bora, token: "not a token" }, as),
    refusedWith("BAD_REQUEST"),
  );
});

test("turning a channel off clears its settings and restarts messaging when it would keep answering", async () => {
  const owner = await signUp();
  const { hub, requests, bora } = await fakeHermes({
    "PUT /api/messaging/platforms/whatsapp": { body: { ok: true, hot_served: false } },
    "POST /api/gateway/restart": { body: { ok: true, pid: 1, name: "gateway-restart" } },
  });
  const as = { context: context(owner, hub) };
  await call(appRouter.messaging.turnOff, { botId: bora, channel: "whatsapp" }, as);
  const sent = requests();
  assert.deepEqual(sent.find((r) => r.key.startsWith("PUT"))?.body, {
    enabled: false,
    env: {},
    clear_env: [
      "WHATSAPP_ENABLED",
      "WHATSAPP_MODE",
      "WHATSAPP_ALLOWED_USERS",
      "WHATSAPP_DM_POLICY",
    ],
    profile: "bora",
  });
  const restart = sent.find((r) => r.key === "POST /api/gateway/restart");
  assert.equal(restart?.query.profile, "bora");
});

test("another platform is saved for its Bot only, and a change the gateway did not pick up asks for a restart", async () => {
  const owner = await signUp();
  const token = `xoxb-${randomBytes(18).toString("hex")}`;
  const { hub, requests, bora } = await fakeHermes({
    "PUT /api/messaging/platforms/slack": {
      body: { ok: true, platform: "slack", hot_served: false },
    },
    "GET /api/messaging/platforms": {
      body: {
        platforms: [
          platform("slack", { enabled: true, configured: true, state: "pending_restart" }),
        ],
      },
    },
    "GET /api/status": { body: { gateway_running: true, gateway_platforms: {} } },
    "POST /api/gateway/restart": { body: { ok: true } },
  });
  const as = { context: context(owner, hub) };
  const saved = await call(
    appRouter.messaging.savePlatform,
    {
      botId: bora,
      platform: "slack",
      enabled: true,
      values: { SLACK_BOT_TOKEN: token },
      clear: ["SLACK_ALLOWED_USERS"],
    },
    as,
  );
  assert.deepEqual(saved, { ok: true, restart: "needed" });
  const put = requests().find((r) => r.key === "PUT /api/messaging/platforms/slack");
  assert.equal(put?.query.profile, "bora");
  assert.deepEqual(put?.body, {
    enabled: true,
    env: { SLACK_BOT_TOKEN: token },
    clear_env: ["SLACK_ALLOWED_USERS"],
    profile: "bora",
  });
  const overview = await call(appRouter.messaging.overview, { botId: bora }, as);
  assert.equal(overview.restartNeeded, true);
  assert.equal(overview.platforms[0]?.state, "starting");
  assert.doesNotMatch(JSON.stringify(overview), new RegExp(token));

  // Turning it off restarts messaging at once, so the gateway stops answering there.
  await call(
    appRouter.messaging.savePlatform,
    { botId: bora, platform: "slack", enabled: false },
    as,
  );
  const saves = requests().filter((r) => r.key === "PUT /api/messaging/platforms/slack");
  assert.deepEqual(saves.at(-1)?.body, {
    enabled: false,
    env: {},
    clear_env: [],
    profile: "bora",
  });
  assert.equal(requests().at(-1)?.key, "POST /api/gateway/restart");

  const before = requests().length;
  await assert.rejects(
    call(
      appRouter.messaging.savePlatform,
      { botId: bora, platform: "telegram", enabled: false },
      as,
    ),
    refusedWith("BAD_REQUEST"),
  );
  assert.equal(requests().length, before, "Telegram is saved through its own setup only");
});

test("nobody from outside is let in while Hermes does not keep the Bot's people apart", async () => {
  const owner = await signUp();
  const saved = { body: { ok: true, hot_served: true } };
  const { hub, requests, bora } = await fakeHermes({
    "GET /api/config": { status: 503, body: { detail: "Not now" } },
    "PUT /api/messaging/platforms/slack": saved,
  });
  const as = { context: context(owner, hub) };
  const { messaging } = appRouter;
  const token = `123456789:${randomBytes(24).toString("base64url")}`;
  const slack = { botId: bora, platform: "slack" };
  const openings = [
    () => call(messaging.telegramStart, { botId: bora, name: "Bora" }, as),
    () => call(messaging.telegramLink, { botId: bora, token }, as),
    () => call(messaging.whatsAppStart, { botId: bora, mode: "spare" }, as),
    () => call(messaging.savePlatform, { ...slack, enabled: true }, as),
    () => call(messaging.allow, { ...slack, requestId: "0123456789abcdef" }, as),
  ];
  for (const open of openings) await assert.rejects(open, refusedWith("NOT_KEPT_APART"));
  assert.deepEqual([...new Set(requests().map((r) => r.key))], ["GET /api/config"]);
  assert.deepEqual(await call(messaging.savePlatform, { ...slack, enabled: false }, as), {
    ok: true,
    restart: "none",
  });
});

test("only a change that is made and lets somebody in turns the Bot's notes off", async () => {
  const owner = await signUp();
  const token = () => `123456789:${randomBytes(24).toString("base64url")}`;
  const a2a = { key: "A2A_BEARER_TOKEN", is_set: false, is_password: true };
  const { hub, requests, bora, main } = await fakeHermes({
    "GET /api/config": [
      { when: { profile: "default" }, body: KEPT_APART_CONFIG },
      { status: 503, body: { detail: "Not now" } },
    ],
    "GET /api/messaging/platforms": {
      body: { platforms: [platform("a2a", { env_vars: [a2a] })] },
    },
    "PUT /api/messaging/platforms/telegram": { body: { ok: true, hot_served: true } },
  });
  const as = { context: context(owner, hub) };
  const { messaging } = appRouter;
  const read = () => requests().filter((r) => r.query.profile === "bora" && r.key.includes("conf"));
  const taken = token();
  assert.ok((await call(messaging.telegramLink, { botId: main, token: taken }, as)).ok);
  const link = (value: string) => call(messaging.telegramLink, { botId: bora, token: value }, as);
  const turnOn = (platform: string) =>
    call(messaging.savePlatform, { botId: bora, platform, enabled: true }, as);

  await assert.rejects(link("not a token"), refusedWith("BAD_REQUEST"));
  await assert.rejects(link(taken), refusedWith("CONFLICT"));
  await assert.rejects(turnOn("irc"), refusedWith("BAD_REQUEST"));
  const bare = await turnOn("a2a");
  assert.ok(!bare.ok && bare.field === "A2A_BEARER_TOKEN");
  assert.deepEqual(read(), [], "none of these gets as far as the Bot's memory settings");

  const other = `987654321:${randomBytes(24).toString("base64url")}`;
  await assert.rejects(link(other), refusedWith("NOT_KEPT_APART"));
  const again = await call(messaging.telegramLink, { botId: main, token: other }, as);
  assert.ok(again.ok, "a link that was not made holds the account for nobody");
});

test("an owner names who runs every command in an app, on a Telegram already linked too", async () => {
  const owner = await signUp();
  const { hub, requests, bora } = await fakeHermes({
    "PUT /api/messaging/platforms/telegram": { body: { ok: true, hot_served: true } },
  });
  const saved = await call(
    appRouter.messaging.savePlatform,
    { botId: bora, platform: "telegram", owner: "4242" },
    { context: context(owner, hub) },
  );
  assert.deepEqual(saved, { ok: true, restart: "none" });
  const limits = requests().find((r) => r.key === "PUT /api/config")?.body;
  assert.match(JSON.stringify(limits), /"telegram":\{"extra":\{"allow_admin_from":\["4242"\]/);
});

/** A Hermes that keeps the lists Novogent writes for Telegram, unlike the stand-in's fixed answers. */
async function withLists() {
  const { hub, bora } = await fakeHermes({});
  const lists: { now: unknown } = { now: {} };
  const written = z.object({
    config: z.object({ platforms: z.object({ telegram: z.object({ extra: z.unknown() }) }) }),
  });
  hub.api.request = async (method, path, input) => {
    if (path === "/api/config" && method === "PUT")
      lists.now = written.parse(input.body).config.platforms.telegram.extra;
    if (path === "/api/config" && method === "GET")
      return input.schema.parse({ platforms: { telegram: { extra: lists.now } } });
    return input.schema.parse({ ok: true, hot_served: true, gateway_running: true });
  };
  const channel = { botId: bora, platform: "telegram" };
  const named = async (session: Session) => {
    const as = { context: context(session, hub) };
    const { entries } = await call(appRouter.company.audit, { subjects: ["channelOwner"] }, as);
    return entries.flatMap((entry) => (entry.subject === "channelOwner" ? [entry] : []));
  };
  return { hub, channel, lists, named };
}

test("naming who decides on a channel, and letting them in no more, is recorded and undone", async () => {
  const owner = await signUp();
  const { hub, channel, lists, named } = await withLists();
  const as = { context: context(owner, hub) };
  const save = () => call(appRouter.messaging.savePlatform, { ...channel, owner: "42:42" }, as);
  await save();
  await save();
  const [added, ...others] = await named(owner);
  assert.deepEqual(others, [], "a name already there records nothing");
  assert.ok(added);
  assert.deepEqual(
    [added.botId, added.platform, added.userId, added.before.named, added.after.named],
    [channel.botId, "telegram", "42:42", false, true],
  );
  assert.equal(added.actor.id, owner.user.id);
  const undo = (id: string) => call(appRouter.company.undo, { id }, as);
  assert.deepEqual(await undo(added.id), { subject: "channelOwner" });
  assert.doesNotMatch(JSON.stringify(lists.now), /42:42/);
  assert.equal((await named(owner))[0]?.undoes, added.id);

  await save();
  await call(appRouter.messaging.revoke, { ...channel, userId: "42:42" }, as);
  const [dropped] = await named(owner);
  assert.equal(dropped?.after.named, false);
  assert.ok(dropped);
  await undo(dropped.id);
  assert.match(JSON.stringify(lists.now), /42:42/);
});

test("an owner says which account is their own, and undoing or removing it takes that back", async () => {
  const owner = await signUp();
  const { hub, channel, named } = await withLists();
  const as = { context: context(owner, hub) };
  const save = (change: { owner?: string; removeOwner?: string; mine?: boolean }) =>
    call(appRouter.messaging.savePlatform, { ...channel, ...change }, as);
  const holder = () =>
    accountPerson(store.db, { botId: channel.botId, platform: "telegram", id: "4242" });

  await save({ owner: "4242" });
  assert.equal(await holder(), null, "deciding there makes it nobody's account");
  await save({ owner: "4242", mine: true });
  assert.equal(await holder(), owner.user.id);
  const [claimed] = await named(owner);
  assert.deepEqual(claimed?.before, { named: true, account: null });
  assert.deepEqual(claimed?.after, { named: true, account: owner.user.id });

  assert.ok(claimed);
  await call(appRouter.company.undo, { id: claimed.id }, as);
  assert.equal(await holder(), null);

  await save({ owner: "4242", mine: true });
  await save({ removeOwner: "4242" });
  assert.equal(await holder(), null, "a removed account is nobody's");
  await assert.rejects(save({ mine: true }), /names?|account/);
  await assert.rejects(
    call(
      appRouter.messaging.savePlatform,
      { ...channel, platform: "email", owner: "a@example.com", mine: true },
      as,
    ),
    /does not prove who writes/,
  );
});

test("only an owner undoes who decides on a channel, and not once the lists moved on", async () => {
  const { owner, member } = await ownerAndMember();
  const { hub, channel, lists, named } = await withLists();
  const as = { context: context(owner, hub) };
  await call(appRouter.messaging.savePlatform, { ...channel, owner: "4242" }, as);
  const [added] = await named(owner);
  assert.ok(added);
  await testGrant(store.db, owner.user.id, channel.botId, "message");
  await assert.rejects(named(member), refusedWith("FORBIDDEN"));
  await assert.rejects(
    call(appRouter.company.undo, { id: added.id }, { context: context(member, hub) }),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(
    runAction(
      as.context,
      { profile: channel.botId, person: owner.user },
      { action: "company.undo", input: { id: added.id } },
    ),
    /own device/,
  );
  assert.match(JSON.stringify(lists.now), /4242/);
  // Somebody edits Hermes's config by hand.
  lists.now = {};
  await assert.rejects(
    call(appRouter.company.undo, { id: added.id }, as),
    refusedWith("NOT_UNDOABLE"),
  );
  assert.equal((await named(owner)).length, 1);
});

test("a refused change names the setting Hermes's words point at", async () => {
  const owner = await signUp();
  const { hub, bora, main } = await fakeHermes({
    "PUT /api/messaging/platforms/slack": [
      {
        when: { profile: "bora" },
        status: 400,
        body: { detail: "Slack Bot Token must start with xoxb-. Paste the bot token." },
      },
      { status: 409, body: { detail: "Another Bot's listener already uses this port." } },
    ],
    "GET /api/messaging/platforms": {
      body: {
        platforms: [
          platform("slack", {
            env_vars: [
              { key: "SLACK_BOT_TOKEN", prompt: "Slack Bot Token", is_password: true },
              { key: "SLACK_APP_TOKEN", prompt: "Slack App Token", is_password: true },
            ],
          }),
        ],
      },
    },
  });
  const as = { context: context(owner, hub) };
  const values = { SLACK_BOT_TOKEN: "xapp-1", SLACK_APP_TOKEN: "xapp-2" };
  assert.deepEqual(
    await call(appRouter.messaging.savePlatform, { botId: bora, platform: "slack", values }, as),
    {
      ok: false,
      field: "SLACK_BOT_TOKEN",
      message: "Slack Bot Token must start with xoxb-. Paste the bot token.",
    },
  );
  assert.deepEqual(
    await call(
      appRouter.messaging.savePlatform,
      { botId: main, platform: "slack", enabled: true, values },
      as,
    ),
    { ok: false, field: null, message: "Another Bot's listener already uses this port." },
  );
});

test("people asking are listed newest first; Allow lets one in and Not now hides one for everyone", async () => {
  const owner = await signUp();
  const { hub, requests, bora } = await fakeHermes({
    "GET /api/pairing": [
      {
        when: { profile: "bora" },
        body: {
          pending: [
            {
              platform: "whatsapp",
              request_id: "aaaaaaaaaaaaaaaa",
              user_id: "155@lid",
              user_name: "Sam",
              age_minutes: 5,
            },
            {
              platform: "telegram",
              request_id: "bbbbbbbbbbbbbbbb",
              user_id: "42",
              user_name: "",
              age_minutes: 1,
            },
            { platform: "telegram", request_id: "", user_id: "7", user_name: "Old code" },
          ],
          approved: [
            { platform: "telegram", user_id: "9", user_name: "Maya", approved_at: 1_700_000_000 },
          ],
        },
      },
      { body: { pending: [], approved: [] } },
    ],
    "POST /api/pairing/approve": { body: { ok: true, user: { user_id: "42", user_name: "" } } },
    "POST /api/pairing/revoke": { status: 404, body: { detail: "User 9 not found" } },
  });
  const as = { context: context(owner, hub) };
  const waiting = await call(appRouter.messaging.requests, undefined, as);
  assert.deepEqual(waiting.offline, []);
  assert.deepEqual(
    waiting.requests.map((r) => [r.botId, r.platform, r.requestId, r.userName]),
    [
      [bora, "telegram", "bbbbbbbbbbbbbbbb", ""],
      [bora, "whatsapp", "aaaaaaaaaaaaaaaa", "Sam"],
    ],
  );
  const people = await call(appRouter.messaging.people, { botId: bora }, as);
  assert.deepEqual(people.allowed, [
    { platform: "telegram", userId: "9", userName: "Maya", at: 1_700_000_000_000 },
  ]);

  assert.deepEqual(
    await call(
      appRouter.messaging.allow,
      { botId: bora, platform: "telegram", requestId: "bbbbbbbbbbbbbbbb" },
      as,
    ),
    { ok: true },
  );
  assert.deepEqual(requests().find((r) => r.key === "POST /api/pairing/approve")?.body, {
    platform: "telegram",
    request_id: "bbbbbbbbbbbbbbbb",
    profile: "bora",
  });

  await call(
    appRouter.messaging.dismiss,
    { botId: bora, platform: "whatsapp", requestId: "aaaaaaaaaaaaaaaa" },
    as,
  );
  const after = await call(appRouter.messaging.people, { botId: bora }, as);
  assert.deepEqual(
    after.pending.map((r) => r.requestId),
    ["bbbbbbbbbbbbbbbb"],
  );
  assert.deepEqual(
    await call(appRouter.messaging.revoke, { botId: bora, platform: "telegram", userId: "9" }, as),
    { ok: false },
  );
});

test("Hermes's check is told without its English message", async () => {
  const owner = await signUp();
  const { hub, bora } = await fakeHermes({
    "POST /api/messaging/platforms/telegram/test": {
      body: {
        ok: true,
        state: "connected",
        message: "Telegram is connected, but no users are authorized yet",
        auth_posture: "deny_all",
      },
    },
    "POST /api/messaging/platforms/whatsapp/test": {
      body: { ok: false, state: "gateway_stopped", message: "Gateway is not running." },
    },
  });
  const as = { context: context(owner, hub) };
  assert.deepEqual(
    await call(appRouter.messaging.check, { botId: bora, channel: "telegram" }, as),
    { verdict: "nobody" },
  );
  assert.deepEqual(
    await call(appRouter.messaging.check, { botId: bora, channel: "whatsapp" }, as),
    { verdict: "gateway_off" },
  );
});

test("a WhatsApp link shows Hermes's code, then saves the scan and remembers the mode", async () => {
  const owner = await signUp();
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  const { hub, requests, bora } = await fakeHermes({
    "POST /api/messaging/whatsapp/onboarding/start": {
      body: {
        pairing_id: "wa-1",
        status: "waiting",
        qr_payload: "2@made-up,code",
        expires_at: expiresAt,
      },
    },
    "GET /api/messaging/whatsapp/onboarding/wa-1": {
      body: {
        pairing_id: "wa-1",
        status: "connected",
        expires_at: expiresAt,
        account_name: "Bora's phone",
        account_phone: "15551234567",
      },
    },
    "POST /api/messaging/whatsapp/onboarding/wa-1/apply": {
      body: { ok: true, platform: "whatsapp", needs_restart: false, restart_started: true },
    },
  });
  const as = { context: context(owner, hub) };
  const started = await call(appRouter.messaging.whatsAppStart, { botId: bora, mode: "spare" }, as);
  assert.equal(started.phase, "starting");
  const shown = await until(
    () => call(appRouter.messaging.setups, { botId: bora, watching: true }, as),
    (setups) => setups.whatsapp?.phase === "waiting" || setups.whatsapp?.phase === "done",
  );
  // The poll after a second may already have seen the scan; until then the code is on screen.
  if (shown.whatsapp?.phase === "waiting") assert.equal(shown.whatsapp.qr, "2@made-up,code");
  const done = await until(
    () => call(appRouter.messaging.setups, { botId: bora, watching: true }, as),
    (setups) => setups.whatsapp?.phase === "done",
  );
  assert.deepEqual(done.whatsapp, {
    phase: "done",
    mode: "spare",
    qr: null,
    expiresAt: Date.parse(expiresAt),
    account: { name: "Bora's phone", phone: "15551234567" },
    failure: null,
    restart: "started",
  });
  const start = requests().find((r) => r.key === "POST /api/messaging/whatsapp/onboarding/start");
  assert.deepEqual(start?.body, { mode: "bot", profile: "bora", reset_session: false });
});
