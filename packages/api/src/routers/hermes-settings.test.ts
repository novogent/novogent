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

import { actionsOf, runAction } from "../bot-calls";
import { ToolRefusal } from "../company/desk";
import { enrollmentFixture } from "../company/enrollment.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context, ServerContext } from "../context";
import { companyRouter } from "./company";
import { BOT_SETTINGS, SETTING_RULES, settingRefusal } from "../company/setting-actions";
import { hermesSettingsRouter } from "./hermes-settings";
import { appRouter } from "./index";

// A Bot's Hermes settings through their real callers: the procedures with sessions better-auth's
// own sign-up opened, `runAction` as a Bot's call arrives, and the HermesHub against a stand-in
// `hermes` that serves the API host's config routes in the shape Hermes 1.0.5 does, keeping each
// profile's config and recording every call. Nothing reaches a real Hermes.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

const FAKE_HERMES = `#!/usr/bin/env node
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
const log = (entry) => appendFileSync(process.env.HERMES_FAKE_LOG, JSON.stringify(entry) + "\\n");
const fields = {
  "compression.threshold": { type: "number", description: "Compression → Threshold", category: "compression" },
  "compression.enabled": { type: "boolean", description: "Compression → Enabled", category: "compression" },
  timezone: { type: "select", description: "IANA timezone", category: "general", options: ["UTC", "Europe/Istanbul"], clearable: true },
  "approvals.mode": { type: "select", options: ["manual", "smart", "off"], category: "security" },
  model: { type: "string", description: "Default model", category: "general" },
  hooks_auto_accept: { type: "boolean", description: "Hooks Auto Accept", category: "general" },
  "auxiliary.vision.api_key": { type: "string", description: "Auxiliary → Vision → Api Key", category: "auxiliary" },
};
const defaults = { compression: { threshold: 0.5, enabled: true }, timezone: "", approvals: { mode: "manual" }, model: "", hooks_auto_accept: false, auxiliary: { vision: { api_key: "" } } };
const configs = { default: structuredClone(defaults), ada: structuredClone(defaults) };
configs.ada.auxiliary.vision.api_key = "held-value";
const merge = (base, over) => {
  for (const [key, value] of Object.entries(over))
    base[key] = value && typeof value === "object" && !Array.isArray(value) && typeof base[key] === "object" ? merge(base[key], value) : value;
  return base;
};
const server = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk));
  request.on("end", () => {
    const url = new URL(request.url, "http://hermes");
    const profile = url.searchParams.get("profile");
    log({ key: request.method + " " + url.pathname, profile, body: body ? JSON.parse(body) : null });
    const send = (status, value) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(value));
    };
    if (url.pathname === "/api/config/schema") return send(200, { fields, category_order: [] });
    if (url.pathname === "/api/config/defaults") return send(200, defaults);
    const config = configs[profile ?? "default"];
    if (url.pathname !== "/api/config" || !config) return send(404, { detail: "Profile not found" });
    if (request.method === "GET") return send(200, config);
    if (profile === process.env.HERMES_FAKE_REFUSE)
      return send(409, { detail: "Cannot save configuration: it is managed by your package manager." });
    merge(config, JSON.parse(body).config);
    send(200, { ok: true });
  });
});
server.listen(0, "127.0.0.1", () => console.log("HERMES_BACKEND_READY port=" + server.address().port));
process.on("SIGTERM", () => process.exit(0));
`;

const loggedSchema = z.object({ key: z.string(), profile: z.string().nullable() });

const dir = mkdtempSync(join(tmpdir(), "novogent-hermes-settings-"));
const bin = join(dir, "hermes.mjs");
writeFileSync(bin, FAKE_HERMES);
chmodSync(bin, 0o755);
after(() => rmSync(dir, { recursive: true, force: true }));

let store: TestDatabase;
let auth: ReturnType<typeof createAuth>;
let hub: HermesHub;
let botId: string;
let log: string;
let runs = 0;

beforeEach(async () => {
  store = createTestDatabase();
  auth = createAuth(env, store.db);
  runs += 1;
  log = join(dir, `requests-${runs}.jsonl`);
  writeFileSync(log, "");
  process.env.HERMES_FAKE_LOG = log;
  hub = new HermesHub({ install: { bin, agentDir: dir, home: join(dir, `home-${runs}`) } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  botId = botIdOf(hub, "ada");
});
afterEach(() => {
  hub.close();
  delete process.env.HERMES_FAKE_REFUSE;
  store.close();
});

const writes = () =>
  readFileSync(log, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => loggedSchema.parse(JSON.parse(line)))
    .filter((entry) => entry.key === "PUT /api/config");

const server = (): ServerContext => ({
  db: store.db,
  hermes: () => Promise.resolve(hub),
  trustedOrigins: [],
});
const as = (session: Session): Context => ({ ...server(), session });

async function signUp(invitation?: string, name = "Test person"): Promise<Session> {
  const response = await auth.handler(
    new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: env.CORS_ORIGIN },
      body: JSON.stringify({
        name,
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

async function people() {
  const owner = await signUp(undefined, "Owner");
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const member = await signUp(token, "Member");
  return { owner, member };
}

/** The change log's lines about a setting; a first owner's access to the Bots is in it too. */
async function settingChanges(owner: Session) {
  const { entries } = await call(companyRouter.audit, {}, { context: as(owner) });
  return entries.filter((entry) => entry.subject === "hermesSetting");
}

const refused = (words: RegExp) => (error: unknown) =>
  error instanceof ORPCError && error.code === "SETTING_REFUSED" && words.test(error.message);

test("set refuses a guarded setting, one another action owns by that action's name, and a secret, before Hermes is asked", async () => {
  const { owner } = await people();
  const set = (key: string, value: string) =>
    call(hermesSettingsRouter.set, { botId, key, value }, { context: as(owner) });
  await assert.rejects(set("approvals.mode", "off"), refused(/approvals\.mode is guarded/));
  await assert.rejects(set("command_allowlist", "rm"), refused(/is guarded/));
  await assert.rejects(set("model", "other/model"), refused(/belongs to models\.set/));
  await assert.rejects(set("toolsets", "web"), refused(/belongs to abilities\.setTool/));
  await assert.rejects(set("auxiliary.vision.api_key", "x"), refused(/secret.*request_secret/));
  await assert.rejects(set("OPENAI_API_KEY", "x"), refused(/environment value/));
  assert.deepEqual(writes(), []);
});

test("a Bot reads the refusal through runAction, and only an owner's turn sets a setting", async () => {
  const { owner, member } = await people();
  const input = { botId, key: "approvals.mode", value: "off" };
  await assert.rejects(
    runAction(
      server(),
      { profile: botId, person: owner.user },
      { action: "hermesSettings.set", input },
    ),
    (error: unknown) =>
      error instanceof ToolRefusal &&
      error.message.startsWith("hermesSettings.set: SETTING_REFUSED: approvals.mode is guarded"),
  );
  const threshold = { botId, key: "compression.threshold", value: 0.7 };
  await assert.rejects(
    runAction(
      server(),
      { profile: botId, person: member.user },
      {
        action: "hermesSettings.set",
        input: threshold,
      },
    ),
    (error: unknown) =>
      error instanceof ToolRefusal && /"Member" is not an owner/.test(error.message),
  );
  const done = await runAction(
    server(),
    { profile: botId, person: owner.user },
    {
      action: "hermesSettings.set",
      input: threshold,
    },
  );
  assert.deepEqual(done.result, {
    key: "compression.threshold",
    before: 0.5,
    after: 0.7,
    changed: true,
    applies: "now",
  });
  const log = await call(companyRouter.audit, {}, { context: as(owner) });
  assert.deepEqual(log.entries[0]?.actor, { kind: "bot", id: botId, name: botId });
});

test("a Bot sets only the listed settings, and undoes no other one", async () => {
  const closed = [
    "auxiliary.approval.model",
    "browser.executable_path",
    "gateway.allow_all_users",
    "gateway.profile_routes",
    "hooks",
    "memory.memory_enabled",
    "plugins.host.launcher",
    "proxy.enabled",
    "security.redact_secrets",
    "skills.inline_shell",
    "terminal.cwd",
    "terminal.docker_image",
    "terminal.docker_mount_cwd_to_workspace",
    "a_later_hermes.unknown_switch",
  ];
  for (const key of closed) {
    assert.match(settingRefusal(key, "bot") ?? "", /not a Bot's to change/, key);
    assert.equal(settingRefusal(key, "person"), null, key);
  }
  // A listed section still gives way to the rule of a setting inside it.
  assert.equal(settingRefusal("display.show_reasoning", "bot"), null);
  assert.match(settingRefusal("display.busy_input_mode", "bot") ?? "", /bots\.setBusyInput/);
  for (const key of BOT_SETTINGS) assert.equal(settingRefusal(key, "bot"), null, key);

  const { owner } = await people();
  const asOwner = { context: as(owner) };
  const caller = { profile: botId, person: owner.user };
  const hooks = { botId, key: "hooks_auto_accept", value: true };
  await call(hermesSettingsRouter.set, hooks, asOwner);
  const [change] = await settingChanges(owner);
  assert.ok(change);
  await assert.rejects(
    runAction(server(), caller, {
      action: "hermesSettings.set",
      input: { ...hooks, value: false },
    }),
    (error: unknown) => error instanceof ToolRefusal && /not a Bot's to change/.test(error.message),
  );
  await assert.rejects(
    runAction(server(), caller, { action: "company.undo", input: { id: change.id } }),
    (error: unknown) => error instanceof ToolRefusal && /NOT_UNDOABLE/.test(error.message),
  );
  assert.equal(writes().length, 1, "only the owner's own change was written");
  const read = (context: Context) =>
    call(hermesSettingsRouter.list, { botId, within: "hooks_auto_accept" }, { context });
  assert.equal((await read(as(owner))).settings[0]?.refused, null);
  const shown = await runAction(server(), caller, {
    action: "hermesSettings.list",
    input: { botId, within: "hooks_auto_accept" },
  });
  assert.match(JSON.stringify(shown.result), /not a Bot's to change/);
});

test("an owner lists the settings with Hermes's types and values, a secret's value never shown", async () => {
  const { owner, member } = await people();
  await assert.rejects(
    call(hermesSettingsRouter.list, { botId }, { context: as(member) }),
    (error: unknown) => error instanceof ORPCError && error.code === "FORBIDDEN",
  );
  const listed = await call(
    hermesSettingsRouter.list,
    { botId, within: "auxiliary" },
    { context: as(owner) },
  );
  assert.deepEqual(listed.sections, [
    { name: "compression", count: 2 },
    { name: "timezone", count: 1 },
    { name: "approvals", count: 1 },
    { name: "model", count: 1 },
    { name: "hooks_auto_accept", count: 1 },
    { name: "auxiliary", count: 1 },
  ]);
  const [key] = listed.settings;
  assert.equal(key?.key, "auxiliary.vision.api_key");
  assert.equal(key?.value, null);
  assert.match(key?.refused ?? "", /secret/);
  const compression = await call(
    hermesSettingsRouter.list,
    { botId, within: "compression" },
    { context: as(owner) },
  );
  assert.deepEqual(
    compression.settings.map(({ key, type, value, refused }) => ({ key, type, value, refused })),
    [
      { key: "compression.threshold", type: "number", value: 0.5, refused: null },
      { key: "compression.enabled", type: "boolean", value: true, refused: null },
    ],
  );
  await assert.rejects(
    call(hermesSettingsRouter.list, { botId: `b~${"0".repeat(32)}` }, { context: as(owner) }),
    (error: unknown) => error instanceof ORPCError && error.code === "NOT_FOUND",
  );
});

test("a page asks for settings by key or by words, and puts Hermes's default back", async () => {
  const { owner } = await people();
  const context = { context: as(owner) };
  const list = (wanted: { keys?: string[]; search?: string }) =>
    call(hermesSettingsRouter.list, { botId, ...wanted }, context);
  const picked = await list({ keys: ["approvals.mode", "compression.threshold", "gone.later"] });
  assert.deepEqual(
    picked.settings.map(({ key, standard, held }) => ({ key, standard, held })),
    [
      { key: "approvals.mode", standard: "manual", held: { by: "guard", guard: "approvals" } },
      { key: "compression.threshold", standard: 0.5, held: null },
    ],
  );
  const words = await list({ search: "vision api" });
  assert.equal(words.found, 1);
  assert.deepEqual(words.settings[0]?.held, { by: "secret" });
  assert.equal(words.settings[0]?.value, null);
  assert.doesNotMatch(JSON.stringify(words), /held-value/);
  assert.equal((await list({ search: "no such words" })).found, 0);

  const set = (value: number) =>
    call(hermesSettingsRouter.set, { botId, key: "compression.threshold", value }, context);
  await set(0.8);
  assert.equal((await set(0.5)).before, 0.8);
  assert.equal((await settingChanges(owner)).length, 2);
});

test("set checks Hermes's type, records the value before and after, and the change log puts it back", async () => {
  const { owner, member } = await people();
  const set = (value: unknown, session = owner) =>
    call(
      hermesSettingsRouter.set,
      { botId, key: "timezone", value: value as string },
      { context: as(session) },
    );
  await assert.rejects(set("UTC", member), (error: unknown) => {
    return error instanceof ORPCError && error.code === "FORBIDDEN";
  });
  await assert.rejects(set("Mars/Olympus"), refused(/timezone takes one of: "UTC"/));
  assert.deepEqual(await set("Europe/Istanbul"), {
    key: "timezone",
    before: "",
    after: "Europe/Istanbul",
    changed: true,
    applies: "messagingRestart",
  });
  assert.equal((await set("Europe/Istanbul")).changed, false);

  const page = await settingChanges(owner);
  assert.equal(page.length, 1, "a value the setting already had records nothing");
  const [entry] = page;
  assert.ok(entry?.subject === "hermesSetting");
  assert.deepEqual(
    { botId: entry.botId, key: entry.key, before: entry.before, after: entry.after },
    { botId, key: "timezone", before: "", after: "Europe/Istanbul" },
  );
  assert.equal(entry.undoable, true);

  assert.deepEqual(await call(companyRouter.undo, { id: entry.id }, { context: as(owner) }), {
    subject: "hermesSetting",
  });
  const listed = await call(
    hermesSettingsRouter.list,
    { botId, within: "timezone" },
    { context: as(owner) },
  );
  assert.equal(listed.settings[0]?.value, "");
  const [undo, undone] = await settingChanges(owner);
  assert.equal(undo?.undoes, entry.id);
  assert.equal(undone?.undone, true);
  assert.deepEqual(
    writes().map((entry) => entry.profile),
    ["ada", "ada"],
  );
});

test("a companion enforces model ownership and the company undoes only its own Bot's setting", async (t) => {
  const { db, owner, installations, connect, second, roster } = await enrollmentFixture(t);
  Object.assign(second.api, { request: hub.api.request.bind(hub.api) });
  const home = await installations.attachRemote(connect());
  const bot = (await roster()).find((bot) => !bot.isDefault);
  assert.ok(bot);
  const asOwner = {
    context: {
      db,
      installations,
      hermes: installations.resolve,
      session: owner,
      trustedOrigins: [],
    },
  };
  const set = (key: string, value: string) =>
    call(hermesSettingsRouter.set, { botId: bot.id, key, value }, asOwner);
  const list = (within: string) =>
    call(hermesSettingsRouter.list, { botId: bot.id, within }, asOwner);
  await assert.rejects(set("model", "blocked"), refused(/models\.set/));
  await assert.rejects(set("auxiliary.vision.api_key", "blocked"), refused(/secret/));
  const models = await list("model");
  assert.match(models.settings[0]?.refused ?? "", /models\.set/);
  const hidden = await list("auxiliary");
  assert.equal(hidden.settings[0]?.value, null);
  assert.equal(writes().length, 0);
  assert.equal((await set("timezone", "UTC")).changed, true);
  const [entry] = (await call(companyRouter.audit, {}, asOwner)).entries;
  assert.ok(entry?.subject === "hermesSetting");
  assert.equal(entry.botId, bot.id);
  await installations.disconnect(home);
  await assert.rejects(
    call(companyRouter.undo, { id: entry.id }, asOwner),
    (error: unknown) => error instanceof ORPCError && error.code === "SERVICE_UNAVAILABLE",
  );
  assert.equal(writes().length, 1);
  await installations.attachRemote(connect(), home);
  await call(companyRouter.undo, { id: entry.id }, asOwner);
  assert.equal((await list("timezone")).settings[0]?.value, "");
  assert.deepEqual(
    writes().map((entry) => entry.profile),
    ["default", "default"],
  );
});

test("Hermes's own refusal is the reason set gives, and nothing is recorded", async () => {
  const { owner } = await people();
  process.env.HERMES_FAKE_REFUSE = "ada";
  await assert.rejects(
    call(
      hermesSettingsRouter.set,
      { botId, key: "compression.enabled", value: false },
      { context: as(owner) },
    ),
    refused(/Hermes refused compression\.enabled: Cannot save configuration/),
  );
  assert.equal((await settingChanges(owner)).length, 0);
});

test("each owned setting names the action that changes it, and each guard says why", () => {
  const owners = Object.fromEntries(
    SETTING_RULES.flatMap((rule) => ("owner" in rule ? [[rule.owner, rule.keys]] : [])),
  );
  assert.deepEqual(owners, {
    "models.set": ["model", "model_context_length"],
    "models.setThinking": ["agent.reasoning_effort"],
    "models.setHelpers": ["delegation.provider", "delegation.model"],
    "accounts.setHelper": [
      "auxiliary.title_generation.provider",
      "auxiliary.title_generation.model",
      "auxiliary.title_generation.base_url",
      "auxiliary.title_generation.api_mode",
      "auxiliary.compression.provider",
      "auxiliary.compression.model",
      "auxiliary.compression.base_url",
      "auxiliary.compression.api_mode",
      "auxiliary.vision.provider",
      "auxiliary.vision.model",
      "auxiliary.vision.base_url",
      "auxiliary.vision.api_mode",
    ],
    "accounts.setBackups": ["fallback_providers", "fallback"],
    "accounts.setKeyOrder": ["credential_pool_strategies"],
    "accounts.saveServer": ["providers", "custom_providers"],
    "accounts.setPictures": ["image_gen"],
    "accounts.signInStart": ["auth"],
    "abilities.setTool": ["toolsets", "platform_toolsets", "agent.disabled_toolsets"],
    "abilities.setPlugin": ["plugins.enabled", "plugins.disabled", "plugins.entries"],
    "memory.connect": ["memory.provider"],
    "memory.setLearning": [
      "memory.write_approval",
      "skills.write_approval",
      "auxiliary.background_review.enabled",
    ],
    "abilities.setSkill": ["skills.disabled", "skills.auto_load"],
    "company.joinBot": ["skills.external_dirs"],
    "company.setPolicy": ["skills.create_dir", "checkpoints.enabled"],
    "computer.setCommandPlace": ["terminal.backend"],
    "computer.setBrowserOnScreen": ["browser.headed", "bot_desktop.auto_start"],
    "messaging.savePlatform": [
      "discord",
      "slack",
      "telegram",
      "matrix",
      "mattermost",
      "whatsapp",
      "platforms",
      "group_sessions_per_user",
      "unauthorized_dm_behavior",
    ],
    "voice.setUp": ["tts", "stt"],
    "voice.choose": ["voice.voice_chat_mode"],
    "connections.connect": ["mcp_servers"],
    "routines.update": ["cron"],
    "bots.setBusyInput": ["display.busy_input_mode"],
    "groups.setup": ["hosted_rooms"],
    "passwords.setSource": ["secrets", "vault"],
  });
  const actions = actionsOf(appRouter);
  for (const owner of Object.keys(owners)) assert.ok(actions.has(owner), `${owner} is a procedure`);

  const guarded = SETTING_RULES.flatMap((rule) => ("guarded" in rule ? rule.keys : []));
  for (const key of [
    "approvals",
    "command_allowlist",
    "terminal.docker_volumes",
    "dashboard",
    "webapp",
    "display.prompt_suggestions",
    "skills.index_desc_limit",
  ])
    assert.ok(guarded.includes(key), `${key} is guarded`);
  for (const key of ["security.redact_secrets", "hooks", "proxy.enabled"])
    assert.equal(settingRefusal(key, "person"), null, `${key} is open to a person`);
  for (const rule of SETTING_RULES)
    if ("guarded" in rule) assert.ok(rule.guarded.length > 20, `${rule.keys[0]} says why`);
});
