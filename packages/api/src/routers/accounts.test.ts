import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { accounts, type HermesHub, type localModels } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { testPerson } from "../access/access.fixtures";
import { enrollmentFixture } from "../company/enrollment.fixtures";

import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";
import {
  defaultModelOf,
  keyEnding,
  planAccountsOf,
  planLastOf,
  planOf,
  restingModelsOf,
  restingUntil,
  toBackups,
  toConnectWays,
  toCredential,
  toServices,
} from "../company/account-actions";
import { jobErrorOf, toLocalJob, toLocalOverview } from "../company/engine-actions";

// The mappings from Hermes's answers to the API's own shapes, fed with rows shaped like the
// development Hermes's (0.23.6) answers to /api/model/options, /api/providers/oauth, /api/env and
// /api/providers/custom-endpoints.

const found = (over: Partial<accounts.HermesAccounts> = {}): accounts.HermesAccounts => ({
  options: {
    model: "novogent-fake-1",
    provider: "novogent-fake",
    providers: [
      { slug: "anthropic", name: "Anthropic", authenticated: true, models: ["claude-sonnet-5"] },
      {
        slug: "novogent-fake",
        name: "novogent-fake",
        is_current: true,
        is_user_defined: true,
        authenticated: true,
        models: ["novogent-fake-1"],
        aliases: ["custom:novogent-fake", "novogent-fake"],
      },
      {
        slug: "openai-codex",
        name: "OpenAI Codex",
        authenticated: true,
        models: ["gpt-5.5"],
        usage: {
          windows: [
            {
              label: "Session",
              used_percent: 12.5,
              resets_at: "2026-10-15T17:00:00+00:00",
              scope: "account",
            },
            {
              label: "Weekly",
              used_percent: 4,
              resets_at: "2026-10-20T05:01:00+00:00",
              scope: "account",
            },
            { label: "Opus week", used_percent: 99, scope: "model" },
          ],
        },
      },
      { slug: "openrouter", name: "OpenRouter", authenticated: true, models: ["x/y"] },
      {
        slug: "claude-subscription-directsdk-experimental",
        name: "Claude Subscription DirectSDK (Experimental)",
        authenticated: true,
        models: ["claude-sonnet-5-5[1m]"],
      },
      { slug: "moa", name: "Mixture", authenticated: true, models: ["a"] },
      { slug: "nous", name: "Nous", authenticated: false, models: ["h"] },
    ],
  },
  signIns: [
    {
      id: "openai-codex",
      name: "ChatGPT",
      flow: "device_code",
      disconnectable: true,
      status: { logged_in: true },
    },
    {
      id: "nous",
      name: "Nous Portal",
      flow: "device_code",
      disconnectable: true,
      status: { logged_in: false },
    },
    {
      id: "claude-code",
      name: "Claude Code",
      flow: "external",
      cli_command: "claude setup-token",
      disconnectable: false,
      status: { logged_in: true },
    },
    {
      id: "anthropic",
      name: "Anthropic Account",
      flow: "external",
      cli_command: "hermes auth add anthropic",
      disconnectable: true,
      status: { logged_in: false },
    },
    {
      id: "claude-subscription-directsdk-experimental",
      name: "Claude Subscription DirectSDK (Experimental)",
      flow: "external",
      cli_command: "hermes auth add claude-subscription-directsdk-experimental",
      disconnectable: false,
      status: { logged_in: false },
    },
    {
      id: "nameless",
      name: "No command",
      flow: "external",
      disconnectable: false,
      status: { logged_in: false },
    },
    {
      id: "studio",
      name: "Studio",
      flow: "pkce",
      disconnectable: true,
      status: { logged_in: false },
    },
  ],
  env: {
    OPENROUTER_API_KEY: {
      is_set: true,
      redacted_value: "«redacted:sk-o...1c65»",
      url: "https://openrouter.ai/keys",
      category: "provider",
      is_password: true,
      provider: "openrouter",
      provider_label: "OpenRouter",
      provider_primary: true,
    },
    OPENAI_API_KEY: {
      is_set: false,
      category: "provider",
      is_password: true,
      provider: "openai-api",
      provider_label: "OpenAI API",
      provider_primary: true,
    },
    GEMINI_API_KEY: {
      is_set: false,
      category: "provider",
      is_password: true,
      provider: "gemini",
      provider_label: "Google AI Studio",
      provider_primary: false,
    },
    ANTHROPIC_API_KEY: {
      is_set: false,
      category: "provider",
      is_password: true,
      provider: "anthropic",
      provider_label: "Anthropic",
      provider_primary: true,
    },
    AWS_REGION: {
      is_set: false,
      category: "provider",
      is_password: false,
      provider: "bedrock",
      provider_label: "AWS Bedrock",
    },
    DASHSCOPE_CN_BASE_URL: {
      is_set: false,
      category: "provider",
      is_password: false,
      provider: "alibaba-cn",
      provider_label: "DashScope (China)",
    },
    TELEGRAM_BOT_TOKEN: { is_set: true, category: "messaging", is_password: true },
  },
  endpoints: [
    {
      id: "novogent-fake",
      name: "Fake model",
      base_url: "http://127.0.0.1:5734/v1",
      model: "novogent-fake-1",
    },
  ],
  ...over,
});

test("connected services say how each was connected, the main Bot's first", () => {
  const services = toServices(found(), Date.parse("2026-10-15T09:00:00Z"));
  assert.deepEqual(
    services.map((s) => [s.id, s.kind, s.current, s.removable]),
    [
      ["novogent-fake", "server", true, true],
      ["anthropic", "other", false, false],
      ["openai-codex", "account", false, true],
      ["openrouter", "key", false, true],
      ["claude-subscription-directsdk-experimental", "other", false, false],
    ],
    "the mixture row and a signed-out provider are not services",
  );
  assert.equal(services[4]?.name, "Claude Pro/Max", "a technical name gives way to the product's");
  const server = services[0];
  assert.equal(server?.name, "Fake model");
  assert.equal(server?.host, "127.0.0.1:5734");
  assert.equal(server?.private, true);
  assert.equal(services[3]?.keyEnding, "1c65");
  assert.deepEqual(
    services[2]?.plan.map((w) => [w.period, w.family, w.left]),
    [
      ["session", null, 88],
      ["week", null, 96],
      ["week", "Opus", 1],
    ],
    "a window that caps one model family keeps the family's name",
  );
});

test("the default model is only one a connected service still offers", () => {
  assert.deepEqual(defaultModelOf(found().options), {
    service: "novogent-fake",
    model: "novogent-fake-1",
  });
  const gone = found().options;
  assert.equal(defaultModelOf({ ...gone, model: "retired-model" }), null);
  assert.equal(
    defaultModelOf({ ...gone, providers: gone.providers.filter((p) => !p.is_current) }),
    null,
  );
});

/** Hermes 1.0.7's row for a plan sign-in that expired (`offer_reauth`): kept, with no models. */
const expiredCodex = (current: boolean) => ({
  slug: "openai-codex",
  name: "OpenAI Codex",
  is_current: current,
  is_user_defined: false,
  models: [],
  total_models: 0,
  source: "hermes",
  authenticated: false,
  reauth_required: true,
  warning: "Session for owner@example.test expired. Reconnect to resume.",
  reauth_email: "owner@example.test",
});

/**
 * A Hermes answering the accounts procedures with `options` for `/api/model/options` and the rest
 * from `found()`, its Codex sign-in read as signed out. It records every main model it is told to set.
 */
function accountsHub(options: unknown, poll?: () => Promise<unknown>) {
  const base = found();
  const signIns = base.signIns.map((s) =>
    s.id === "openai-codex" ? { ...s, status: { logged_in: false } } : s,
  );
  const answers: Record<string, unknown> = {
    "GET /api/model/options": options,
    "GET /api/providers/oauth": { providers: signIns },
    "GET /api/env": base.env,
    "GET /api/providers/custom-endpoints": { endpoints: base.endpoints },
    "GET /api/config": {},
    "GET /api/model/recommended-default": { model: null },
    "POST /api/providers/oauth/studio/start": {
      session_id: "session-studio-1",
      flow: "pkce",
      auth_url: "https://studio.example.test",
      expires_in: 90,
      poll_interval: 2,
    },
    "POST /api/providers/oauth/nous/start": {
      session_id: "session-nous-1",
      user_code: "example",
      verification_url: "https://nous.example.test",
      expires_in: 90,
      poll_interval: 2,
    },
    "POST /api/providers/oauth/studio/submit": { ok: true },
    "POST /api/providers/oauth/nous/submit": { ok: true },
    "POST /api/model/set": { ok: true },
    "DELETE /api/providers/oauth/sessions/session-studio-1": {},
  };
  const set: unknown[] = [];
  const calls: string[] = [];
  const api = {
    request: async (
      method: string,
      path: string,
      request: { body?: unknown; schema: { parse: (value: unknown) => unknown } },
    ) => {
      const key = `${method} ${path}`;
      calls.push(key);
      if (poll && key === "GET /api/providers/oauth/studio/poll/session-studio-1")
        return request.schema.parse(await poll());
      if (!(key in answers)) throw new Error(`no answer for ${key}`);
      if (key === "POST /api/model/set") set.push(request.body);
      return request.schema.parse(answers[key]);
    },
  };
  const hub = {
    api,
    listBots: () => Promise.reject(new Error("no gateway in this test")),
    bot: () => ({ call: () => Promise.reject(new Error("no gateway in this test")) }),
  };
  return { hub: hub as unknown as HermesHub, set, calls };
}

test("a sign-in only accepts one return from its own computer and connection", async (t) => {
  const { db, owner, installations, connect, second } = await enrollmentFixture(t);
  const started = Promise.withResolvers<void>();
  const response = Promise.withResolvers<unknown>();
  const left = accountsHub(found().options);
  const right = accountsHub(found().options, () => {
    started.resolve();
    return response.promise;
  });
  const primary = await installations.resolve();
  for (const [hub, fixture] of [
    [primary, left],
    [second, right],
  ] as const) {
    Object.assign(hub.api, { request: fixture.hub.api.request });
    Object.assign(hub, { listBots: async () => [] });
  }
  const home = await installations.attachRemote(connect());
  const as = {
    context: {
      db,
      installations,
      hermes: installations.resolve,
      session: owner,
      trustedOrigins: [],
    },
  };
  const provider = "studio";
  const api = appRouter.accounts;
  for (const blocked of ["anthropic", "claude-code"])
    await assert.rejects(
      call(api.signInStart, { home, provider: blocked }, as),
      (error) => error instanceof ORPCError && error.code === "SIGN_IN_DISABLED",
    );
  const open = async (target: string) => {
    const { session } = await call(api.signInStart, { home: target, provider }, as);
    return { home: target, provider, session };
  };
  const local = await open("primary");
  const remote = await open(home);
  assert.notEqual(local.session, remote.session);
  const submit = (input: typeof remote) =>
    call(api.signInSubmit, { ...input, code: "example" }, as);
  const refused = (input: typeof remote) =>
    assert.rejects(
      submit(input),
      (error) => error instanceof ORPCError && error.code === "SIGN_IN_CODE_REJECTED",
    );
  await refused({ ...remote, home: "primary" });
  await refused({ ...remote, provider: "nous" });
  assert.deepEqual(await call(api.signInCancel, { home, session: local.session }, as), {
    ok: false,
  });
  const polling = call(api.signInPoll, remote, as);
  await started.promise;
  await submit(remote);
  response.resolve({ status: "pending" });
  assert.deepEqual(await polling, { state: "approved" });
  assert.deepEqual(await call(api.signInPoll, remote, as), { state: "approved" });
  await refused(remote);
  assert.equal(right.calls.filter((key) => key.endsWith("/submit")).length, 1);
  assert.equal(left.calls.filter((key) => key.endsWith("/submit")).length, 0);
  assert.deepEqual(await call(api.signInCancel, local, as), { ok: true });
  await refused(local);
  const stale = await open(home);
  await installations.disconnect(home);
  await installations.attachRemote(connect(), home);
  await refused(stale);
  assert.deepEqual(await call(api.signInPoll, stale, as), { state: "expired" });
});

/** Runs `run` as the installation's owner against `hub`, on a throwaway database. */
async function asOwner<T>(
  hub: HermesHub,
  run: (options: { context: Context }) => Promise<T>,
): Promise<T> {
  const store = createTestDatabase();
  try {
    const context: Context = {
      session: await testPerson(store.db, "owner", { owner: true }),
      db: store.db,
      trustedOrigins: [],
      hermes: () => Promise.resolve(hub),
    };
    return await run({ context });
  } finally {
    store.close();
  }
}

test("an expired plan sign-in stays the main Bot's service and asks for a sign-in again", async () => {
  const { hub, set } = accountsHub({
    model: "gpt-5.5",
    provider: "openai-codex",
    providers: [
      expiredCodex(true),
      { slug: "openrouter", name: "OpenRouter", authenticated: true, models: ["x/y"] },
      { slug: "nous", name: "Nous", authenticated: true, models: ["h"] },
    ],
  });
  await asOwner(hub, async (asIt) => {
    const overview = await call(appRouter.accounts.overview, { home: "primary" }, asIt);
    assert.deepEqual(overview.defaultModel, { service: "openai-codex", model: "gpt-5.5" });
    assert.deepEqual(
      overview.services.map((s) => [s.id, s.kind, s.current, s.expiredSignIn]),
      [
        ["openai-codex", "account", true, { account: "owner@example.test" }],
        ["openrouter", "key", false, null],
        ["nous", "other", false, null],
      ],
    );
    const { session } = await call(
      appRouter.accounts.signInStart,
      { home: "primary", provider: "nous" },
      asIt,
    );
    await call(
      appRouter.accounts.signInSubmit,
      { home: "primary", provider: "nous", session, code: "ABCD-1234" },
      asIt,
    );
  });
  assert.deepEqual(set, [], "signing in elsewhere does not move the main Bot off its plan");
});

test("a Bot's model list keeps its own service whose sign-in expired, with its model only; another expired one goes", async () => {
  const options = (provider: string) => ({
    model: "gpt-5.5",
    provider,
    providers: [
      expiredCodex(provider === "openai-codex"),
      { slug: "openrouter", name: "OpenRouter", authenticated: true, models: ["x/y"] },
    ],
  });
  const listed = (answer: unknown) => {
    const hub = {
      bot: () => ({
        call: async (
          _method: string,
          _params: unknown,
          schema: { parse: (v: unknown) => unknown },
        ) => schema.parse(answer),
      }),
    } as unknown as HermesHub;
    return asOwner(hub, async (asIt) => {
      await bindTestProfiles(asIt.context.db, hub, ["default", "ada"]);
      return call(appRouter.models.options, { botId: botIdOf(hub, "ada") }, asIt);
    });
  };
  const own = await listed(options("openai-codex"));
  assert.deepEqual(own.current, { service: "openai-codex", model: "gpt-5.5" });
  assert.deepEqual(
    own.groups.map((g) => [g.service, g.signInExpired, g.models.map((m) => m.id)]),
    [
      ["openai-codex", true, ["gpt-5.5"]],
      ["openrouter", false, ["x/y"]],
    ],
  );
  const other = await listed(options("openrouter"));
  assert.deepEqual(
    other.groups.map((g) => g.service),
    ["openrouter"],
  );
});

test("with no model that works the main Bot moves to a working service, never an expired one", async () => {
  const { hub, set } = accountsHub({
    model: "claude-sonnet-5",
    provider: "anthropic",
    providers: [
      expiredCodex(false),
      {
        slug: "anthropic",
        name: "Anthropic",
        is_current: true,
        models: ["claude-sonnet-5"],
        source: "configured-current",
        authenticated: false,
        warning: "Configured provider missing usable credentials; paste ANTHROPIC_API_KEY.",
      },
      { slug: "openrouter", name: "OpenRouter", authenticated: true, models: ["x/y"] },
    ],
  });
  await asOwner(hub, async (asIt) => {
    const overview = await call(appRouter.accounts.overview, { home: "primary" }, asIt);
    assert.equal(overview.defaultModel, null, "a key that is gone is not an expired sign-in");
    assert.deepEqual(
      overview.services.map((s) => [s.id, s.current, s.expiredSignIn !== null]),
      [
        ["openai-codex", false, true],
        ["openrouter", false, false],
      ],
    );
    const { session } = await call(
      appRouter.accounts.signInStart,
      { home: "primary", provider: "studio" },
      asIt,
    );
    await call(
      appRouter.accounts.signInSubmit,
      { home: "primary", provider: "studio", session, code: "ABCD-1234" },
      asIt,
    );
  });
  assert.deepEqual(set, [
    { scope: "main", provider: "openrouter", model: "x/y", confirm_expensive_model: true },
  ]);
});

/** `accountsHub` with the Bots `default`, `ada` and `bora`, its model writes answered by `answer`. */
function teamHub(answer: (profile: string, confirmed: boolean) => unknown) {
  const { hub } = accountsHub({
    model: "x/y",
    provider: "openrouter",
    providers: [
      { slug: "openrouter", name: "OpenRouter", authenticated: true, models: ["x/y", "x/tiny"] },
    ],
  });
  const request = hub.api.request.bind(hub.api);
  const writes: unknown[] = [];
  hub.listBots = (async () =>
    ["default", "ada", "bora"].map((name) => ({ name }))) as unknown as typeof hub.listBots;
  hub.api.request = async (method, path, options) => {
    if (path !== "/api/model/set") return request(method, path, options);
    const { task, provider, model, confirm_expensive_model } = options.body as Record<
      string,
      unknown
    >;
    writes.push([options.profile, task, provider, model]);
    return options.schema.parse(answer(options.profile ?? "", confirm_expensive_model === true));
  };
  return { hub, writes };
}

test("a helper model asks with Hermes's reasons first, then reaches every Bot, and so does automatic", async () => {
  const { hub, writes } = teamHub((profile, confirmed) => {
    if (profile === "ada") throw new Error("this Bot is out of reach");
    return confirmed || profile !== "default"
      ? { ok: true }
      : {
          ok: false,
          confirm_required: true,
          confirm_message:
            "!!! CONTRIBUTOR TIER — TRAINS ON YOUR DATA !!!\n\nConfirm only if fine.",
        };
  });
  const choice = { service: "openrouter", model: "x/tiny" };
  await asOwner(hub, async (asIt) => {
    const pick = { home: "primary", task: "vision" as const, choice };
    assert.deepEqual(await call(appRouter.accounts.setHelper, pick, asIt), {
      outcome: "confirm",
      warnings: [{ kind: "training" }],
    });
    assert.deepEqual(writes, [["default", "vision", "openrouter", "x/tiny"]], "no other Bot yet");
    writes.length = 0;
    assert.deepEqual(await call(appRouter.accounts.setHelper, { ...pick, confirmed: true }, asIt), {
      outcome: "saved",
      warnings: [],
    });
    const everyBot = (provider: string, model: string) =>
      ["default", "ada", "bora"].map((name) => [name, "vision", provider, model]);
    assert.deepEqual(writes, everyBot("openrouter", "x/tiny"), "one Bot's failure stops no other");
    writes.length = 0;
    await call(appRouter.accounts.setHelper, { ...pick, choice: null, confirmed: true }, asIt);
    assert.deepEqual(writes, everyBot("auto", ""));
  });
});

test("a helper model the main Bot refuses fails and changes no other Bot", async () => {
  const { hub, writes } = teamHub(() => {
    throw new Error("refused");
  });
  await asOwner(hub, async (asIt) => {
    const choice = { service: "openrouter", model: "x/tiny" };
    await assert.rejects(
      call(appRouter.accounts.setHelper, { home: "primary", task: "vision", choice }, asIt),
    );
  });
  assert.equal(writes.length, 1);
});

test("a new Bot starts with the main Bot's helper models", async () => {
  const written: Record<string, unknown>[] = [];
  const answers: Record<string, unknown> = {
    "/api/tools/toolsets": [],
    "/api/tools/toolsets/image_gen/config": { providers: [] },
    "/api/tools/toolsets/image_gen": { ok: true, enabled: false },
    "/api/model/auxiliary": {
      tasks: [
        { task: "vision", provider: "openrouter", model: "x/tiny" },
        { task: "compression", provider: "auto", model: "" },
      ],
    },
    "/api/config": {},
  };
  const api: Pick<HermesHub["api"], "request"> = {
    request: async (method, path, { profile, body, schema }) => {
      if (method === "PUT" && path === "/api/config") {
        assert.equal(profile, "nova");
        written.push((body as { config: Record<string, unknown> }).config);
        return schema.parse({ ok: true });
      }
      return schema.parse(answers[path]);
    },
  };
  await accounts.followMain({ api } as unknown as HermesHub, "nova");
  assert.deepEqual(written.find((config) => "auxiliary" in config)?.auxiliary, {
    title_generation: { provider: "auto", model: "" },
    compression: { provider: "auto", model: "" },
    vision: { provider: "openrouter", model: "x/tiny" },
  });
});

test("the ways to connect list sign-ins, every key provider, and what is not offered here", () => {
  const ways = toConnectWays(found());
  assert.deepEqual(
    ways.signIns.map((s) => [s.id, s.way, s.connected]),
    [
      ["openai-codex", "code", true],
      ["nous", "code", false],
      ["studio", "page", false],
    ],
    "a sign-in that needs the provider's own program on the server is not offered",
  );
  assert.deepEqual(
    ways.terminal.map((s) => [s.id, s.name, s.command, s.connected]),
    [["claude-subscription-directsdk-experimental", "Claude Pro/Max", "claude auth login", false]],
    "a Claude plan signs in through Claude Code; Hermes's other Claude sign-ins are not offered",
  );
  assert.deepEqual(ways.notHere, ["AWS Bedrock"], "an address-only row is not a service");
  assert.deepEqual(
    ways.keys.map((k) => [k.key, k.service, k.connected, k.keysUrl]),
    [
      ["OPENROUTER_API_KEY", "openrouter", true, "https://openrouter.ai/keys"],
      ["OPENAI_API_KEY", "openai-api", false, null],
      ["ANTHROPIC_API_KEY", "anthropic", false, null],
    ],
    "only a provider's primary key, never another category's secret",
  );
});

test("backup models are ready only while a connected service offers them", () => {
  const backups = toBackups(
    {
      entries: [
        { provider: "openrouter", model: "x/y" },
        { provider: "custom:novogent-fake", model: "novogent-fake-1" },
        { provider: "nous", model: "h" },
        { provider: "custom", model: "m", base_url: "http://10.0.0.2:8000/v1" },
      ],
      waitSeconds: 120,
    },
    found().options,
  );
  assert.deepEqual(
    backups.models.map((m) => [m.service, m.ready]),
    [
      ["openrouter", true],
      ["novogent-fake", true],
      ["nous", false],
      ["custom", true],
    ],
  );
  assert.equal(backups.waitOutShortLimits, true);
});

test("a service's keys and accounts show their state, never their secret", () => {
  assert.deepEqual(
    toCredential({
      index: 2,
      id: "a1b2c3",
      auth_type: "api_key",
      source: "manual",
      last_status: "exhausted",
      request_count: 7,
      token_preview: "sk-o...9f3a",
    }),
    { id: "a1b2c3", kind: "key", ending: "9f3a", state: "resting", uses: 7 },
  );
  assert.deepEqual(
    toCredential({
      index: 1,
      id: "bb4041",
      auth_type: "oauth",
      source: "device_code",
      last_status: "dead",
      token_preview: "eyJh...pU8w",
    }),
    { id: "bb4041", kind: "account", ending: null, state: "signedOut", uses: 0 },
  );
});

test("plans with several accounts answer with the roomiest; rests that passed are forgotten", () => {
  const plan = planOf({
    accounts: [
      { state: "limited", windows: [{ label: "Weekly", used_percent: 100, scope: "account" }] },
      { state: "ready", windows: [{ label: "Weekly", used_percent: 40, scope: "account" }] },
      { state: "unavailable", windows: [{ label: "Weekly", used_percent: 0, scope: "account" }] },
    ],
  });
  assert.deepEqual(
    plan.map((w) => w.left),
    [60],
  );
  assert.deepEqual(planOf(undefined), []);
  assert.equal(
    planOf({ windows: [{ label: "Rolling window", used_percent: 5 }] })[0]?.period,
    "session",
  );
  assert.deepEqual(
    planAccountsOf({
      accounts: [
        { state: "limited", windows: [], resets_at: "2026-10-16T00:00:00+00:00" },
        { state: "rested", windows: [{ label: "Weekly", used_percent: 40, scope: "account" }] },
      ],
    }).map((a) => [a.state, a.windows.length, a.resetsAt?.toISOString() ?? null]),
    [
      ["limited", 0, "2026-10-16T00:00:00.000Z"],
      ["unknown", 1, null],
    ],
  );
  assert.deepEqual(planAccountsOf({ accounts: [{ state: "ready", windows: [] }] }), []);
  const stale = {
    windows: [],
    last_known: {
      windows: [{ label: "Weekly", used_percent: 40, scope: "account" }],
      as_of: "2026-10-15T08:00:00+00:00",
    },
  };
  assert.deepEqual(planOf(stale), []);
  assert.equal(planLastOf(stale)?.windows[0]?.left, 60);
  assert.equal(planLastOf(stale)?.readAt.toISOString(), "2026-10-15T08:00:00.000Z");
  assert.equal(planLastOf({ windows: [] }), null);
  const now = Date.parse("2026-10-15T09:00:00Z");
  assert.equal(
    restingUntil({ scope: "account", resets_at: "2026-10-15T17:00:00+00:00" }, now)?.toISOString(),
    "2026-10-15T17:00:00.000Z",
  );
  assert.equal(
    restingUntil({ scope: "account", resets_at: "2026-10-15T08:00:00+00:00" }, now),
    null,
  );
  assert.equal(
    restingUntil({ scope: "models", models: { a: "2026-10-15T17:00:00+00:00" } }, now),
    null,
  );
  assert.deepEqual(
    restingModelsOf(
      { scope: "models", models: { a: "2026-10-15T17:00:00+00:00", b: "2026-10-15T08:00:00Z" } },
      now,
    ).map((r) => r.model),
    ["a"],
  );
  assert.equal(keyEnding("«redacted:***»"), null);
});

test("local model jobs carry a plain reason and no stale speed", () => {
  const raw: localModels.HermesLocalJob = {
    job_id: "a1b2c3",
    kind: "model-download",
    model_id: "qwen-small",
    status: "error",
    phase: "downloading",
    total_bytes: 4000,
    done_bytes: 1000,
    eta_seconds: 30,
    error: "[Errno 28] No space left on device",
    started_at: 1_760_000_000,
  };
  const job = toLocalJob(raw);
  assert.equal(job.kind, "download");
  assert.equal(job.error, "storage");
  assert.equal(job.etaSeconds, null, "a settled job has no time left");
  assert.equal(jobErrorOf("urlopen error timed out"), "network");
  assert.equal(jobErrorOf("HTTP Error 401: Unauthorized"), "signIn");
  assert.equal(jobErrorOf("model needs ~30 GB VRAM+RAM"), "memory");
  assert.equal(jobErrorOf(null), null);
});

test("the local catalog keeps Hermes's estimate and the build for this machine", () => {
  const overview = toLocalOverview(
    {
      status: { runtime_installed: false, models: [] },
      hardware: {
        gpu_name: "GPU",
        vram_usable_bytes: 6e9,
        ram_total_bytes: 64e9,
        ram_available_bytes: 40e9,
      },
      catalog: [
        { id: "big", display_name: "Big", fits: false, size_bytes: 9e10 },
        {
          id: "mid",
          display_name: "Mid",
          fits: true,
          spilled: true,
          model_id: "Mid-Q4",
          size_bytes: 1e10,
        },
      ],
      jobs: [],
    },
    false,
  );
  assert.equal(overview.supported, true);
  assert.deepEqual(
    overview.models.map((m) => [m.id, m.fits, m.spills, m.variant]),
    [
      ["big", false, false, null],
      ["mid", true, true, "Mid-Q4"],
    ],
  );
  assert.equal(overview.canChange, false);
  assert.equal(toLocalOverview(null, true).supported, false);
});
