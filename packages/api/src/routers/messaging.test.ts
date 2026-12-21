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
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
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
  process.env.HERMES_FAKE_ROUTES = JSON.stringify(routes);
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
  });
  assert.doesNotMatch(JSON.stringify(overview), /1234|redacted|\.env/);
  const asMember = await call(
    appRouter.messaging.overview,
    { botId: bora },
    { context: context(member, hub) },
  );
  assert.equal(asMember.canManage, false);
  assert.deepEqual(asMember.platforms[0]?.fields, [], "a member sees no settings");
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
  assert.deepEqual(requests().at(-2)?.body, {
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
