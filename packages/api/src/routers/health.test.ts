import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createInvitation } from "@novogent/auth/invitations";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import type { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { enrollmentFixture } from "../company/enrollment.fixtures";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { serverLogInputSchema } from "../schemas/health";
import { appRouter } from "./index";

// The server's health for its owner, against a Hermes whose dashboard answers `/api/logs`,
// `/api/config/issues` and the audit's action log the way Hermes 1.0.5 does
// (hermes_cli/web_routers/status.py, config_env.py, actions.py); every request is recorded.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

let store: TestDatabase;
let auth: ReturnType<typeof createAuth>;
beforeEach(() => {
  store = createTestDatabase();
  auth = createAuth(env, store.db);
});
afterEach(() => store.close());

async function signUp(name: string, invitation?: string): Promise<Session> {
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

type Request = { method: string; path: string; query: Record<string, unknown> | undefined };

/** A hub whose dashboard answers `answers` by path; `requests` records each read, `written` each write. */
function fakeHub(answers: Record<string, (query: Record<string, unknown>) => unknown>) {
  const requests: Request[] = [];
  const written: { profile?: string; body?: unknown }[] = [];
  const api = {
    request: async (
      method: string,
      path: string,
      options: {
        query?: Record<string, unknown>;
        profile?: string;
        body?: unknown;
        schema: { parse: (value: unknown) => unknown };
      },
    ) => {
      if (method === "PUT") {
        written.push({ profile: options.profile, body: options.body });
        return options.schema.parse({ ok: true });
      }
      requests.push({ method, path, query: options.query });
      const answer = answers[path];
      if (!answer) throw new Error(`no answer for ${path}`);
      return options.schema.parse(answer(options.query ?? {}));
    },
  };
  const listBots = async () => [{ name: "default" }, { name: "ada" }];
  return { hub: { api, listBots } as unknown as HermesHub, requests, written };
}

const context = (session: Session, hermes: () => Promise<HermesHub>): Context => ({
  session,
  db: store.db,
  hermes,
  trustedOrigins: [],
});

const refused = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

test("the owner reads a Bot's log, every Bot's settings problems and the last audit", async () => {
  const owner = await signUp("Owner");
  const { hub, requests } = fakeHub({
    "/api/logs": () => ({ file: "errors", lines: ["2026-12-17 11:00:00,000 ERROR x: boom\n"] }),
    "/api/config/issues": (query) => ({
      issues:
        query.profile === "ada"
          ? [
              {
                severity: "warning",
                message: "Unknown key 'modle'",
                hint: " Did you mean 'model'? ",
              },
            ]
          : [],
    }),
    "/api/config/raw": () => ({ yaml: "model:\n  default: gpt-5\n" }),
    "/api/actions/security-audit/status": () => ({
      running: false,
      exit_code: 0,
      lines: [
        "=== security-audit started 2026-12-17 11:44:55 ===",
        "No known vulnerabilities found across 105 component(s).",
      ],
    }),
  });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const botId = botIdOf(hub, "ada");
  const asOwner = { context: context(owner, () => Promise.resolve(hub)) };

  const log = await call(
    appRouter.settings.serverLog,
    { source: "errors", botId, level: "warning", search: " boom " },
    asOwner,
  );
  assert.deepEqual(log, { lines: ["2026-12-17 11:00:00,000 ERROR x: boom"] });
  assert.deepEqual(requests[0], {
    method: "GET",
    path: "/api/logs",
    query: { file: "errors", lines: 300, profile: "ada", level: "WARNING", search: "boom" },
  });
  assert.ok(!serverLogInputSchema.safeParse({ source: "server", botId, search: "" }).success);
  assert.ok(!serverLogInputSchema.safeParse({ source: "agent", level: "all", search: "" }).success);
  // A development server runs from no installation, so it keeps no service log of its own.
  assert.deepEqual(
    await call(appRouter.settings.serverLog, { source: "server", search: "" }, asOwner),
    { lines: null },
  );

  const problems = await call(appRouter.settings.configIssues, undefined, asOwner);
  assert.deepEqual(problems, {
    inCodex: [],
    issues: [
      {
        botId,
        id: problems.issues[0]?.id,
        severity: "warning",
        message: "Unknown key 'modle'",
        hint: "Did you mean 'model'?",
        kind: "other",
        key: null,
        now: null,
        next: null,
        fixable: false,
      },
    ],
  });
  const id = problems.issues[0]?.id ?? "";
  assert.deepEqual(
    await call(appRouter.settings.fixProblem, { botId, id }, asOwner),
    { entry: null, left: problems },
    "a problem without a certain repair is left as it is",
  );
  assert.deepEqual(await call(appRouter.settings.securityAudit, undefined, asOwner), {
    state: "done",
    at: new Date("2026-12-17T11:44:55").getTime(),
    components: 105,
    findings: [],
  });
});

test("a Bot whose turns run in Codex is a problem until the owner gives them back to Hermes", async () => {
  const owner = await signUp("Owner");
  const runtime: Record<string, string> = { default: "auto", ada: "Codex_App_Server" };
  const { hub, written } = fakeHub({
    "/api/config/issues": () => ({ issues: [] }),
    "/api/config/raw": ({ profile }) => ({
      yaml: `model:\n  default: gpt-5\n  openai_runtime: ${runtime[String(profile)]}\n`,
    }),
  });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  const botId = botIdOf(hub, "ada");
  const asOwner = { context: context(owner, () => Promise.resolve(hub)) };
  const read = () => call(appRouter.settings.configIssues, undefined, asOwner);
  assert.deepEqual(await read(), { inCodex: [botId], issues: [] });

  await call(appRouter.settings.leaveCodex, { botId }, asOwner);
  await call(appRouter.settings.leaveCodex, { botId: botIdOf(hub, "default") }, asOwner);
  assert.deepEqual(
    written,
    [{ profile: "ada", body: { config: { model: { openai_runtime: "auto" } } } }],
    "a Bot that Hermes answers for is not written",
  );
  runtime.ada = "auto";
  assert.deepEqual(await read(), { inCodex: [], issues: [] });
});

test("a person who is not the owner is refused before Hermes, and an unreachable Hermes fails", async () => {
  const owner = await signUp("Owner");
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const member = await signUp("Member", token);
  const untouched = () => Promise.reject(new Error("Hermes must not be reached by a refused call"));
  const asMember = { context: context(member, untouched) };
  const read = { source: "agent", botId: `b~${"0".repeat(32)}`, level: "all", search: "" } as const;
  await assert.rejects(call(appRouter.settings.serverLog, read, asMember), refused("FORBIDDEN"));
  await assert.rejects(
    call(appRouter.settings.configIssues, undefined, asMember),
    refused("FORBIDDEN"),
  );
  await assert.rejects(
    call(appRouter.settings.fixProblem, { botId: read.botId, id: "0".repeat(32) }, asMember),
    refused("FORBIDDEN"),
  );
  await assert.rejects(
    call(appRouter.settings.runSecurityAudit, undefined, asMember),
    refused("FORBIDDEN"),
  );

  const offline = {
    context: context(owner, () => Promise.reject(new Error("Hermes is not running"))),
  };
  await assert.rejects(
    call(appRouter.settings.serverLog, read, offline),
    refused("SERVICE_UNAVAILABLE"),
  );
  assert.deepEqual(
    await call(appRouter.settings.serverLog, { source: "server", search: "" }, offline),
    { lines: null },
  );
});

test("the selected home owns status, settings, log lines and audit even with two default Bots", async (t) => {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const primary = await installations.resolve();
  const home = await installations.attachRemote(connect());
  const [first, other] = await roster();
  assert.ok(first && other && first.id !== other.id);
  const asOwner = {
    context: {
      db,
      session: owner,
      installations,
      hermes: installations.resolve,
      trustedOrigins: [],
    },
  };
  const settings = appRouter.settings;
  const selected = { home };
  const botId = other.id;
  const log = { source: "agent", botId, level: "all", search: "" } as const;
  const primaryReads: string[] = [];
  primary.api.request = async (method, path, input) => {
    primaryReads.push(method + " " + path);
    return input.schema.parse({ version: "1.0.7", gateway_running: true });
  };
  let runtime = "codex_app_server";
  let audits = 0;
  second.api.request = async (method, path, input) => {
    switch (path) {
      case "/api/status":
        return input.schema.parse({ version: "1.0.8", gateway_running: false });
      case "/api/config/issues":
        assert.equal(input.query?.profile, "default");
        return input.schema.parse({ issues: [{ severity: "warning", message: "Companion" }] });
      case "/api/config/raw":
        assert.equal(input.query?.profile, "default");
        return input.schema.parse({ yaml: "model:\n  openai_runtime: " + runtime });
      case "/api/config":
        assert.equal(method, "PUT");
        assert.equal(input.profile, "default");
        assert.deepEqual(input.body, { config: { model: { openai_runtime: "auto" } } });
        runtime = "auto";
        return input.schema.parse({ ok: true });
      case "/api/logs":
        assert.equal(input.query?.profile, "default");
        return input.schema.parse({ lines: ["Companion", "token=placeholder"] });
      case "/api/actions/security-audit/status":
        return input.schema.parse({ running: audits > 0 });
      case "/api/ops/security-audit":
        assert.equal(method, "POST");
        audits++;
        return input.schema.parse({});
      default:
        throw new Error("Unexpected health request");
    }
  };

  assert.equal((await call(settings.server, undefined, asOwner)).hermesVersion, "1.0.7");
  assert.equal((await call(settings.server, selected, asOwner)).hermesVersion, "1.0.8");
  const { inCodex, issues } = await call(settings.configIssues, selected, asOwner);
  assert.deepEqual(inCodex, [botId]);
  assert.deepEqual(
    issues.map((issue) => [issue.botId, issue.severity, issue.message, issue.kind]),
    [[botId, "warning", "Companion", "other"]],
  );
  assert.deepEqual(await call(settings.leaveCodex, { botId }, asOwner), { inCodex: [], issues });
  assert.deepEqual(await call(settings.serverLog, log, asOwner), {
    lines: ["Companion", "[redacted]"],
  });
  assert.deepEqual(await call(settings.securityAudit, selected, asOwner), { state: "never" });
  assert.equal((await call(settings.runSecurityAudit, selected, asOwner)).state, "running");
  assert.equal((await call(settings.runSecurityAudit, selected, asOwner)).state, "running");
  assert.equal(audits, 1);

  await installations.disconnect(home);
  const offline = refused("SERVICE_UNAVAILABLE");
  await assert.rejects(call(settings.server, selected, asOwner), offline);
  await assert.rejects(call(settings.serverLog, log, asOwner), offline);
  await assert.rejects(call(settings.configIssues, selected, asOwner), offline);
  await assert.rejects(call(settings.leaveCodex, { botId }, asOwner), offline);
  await assert.rejects(call(settings.runSecurityAudit, selected, asOwner), offline);
  assert.deepEqual(primaryReads, ["GET /api/status"]);
});

test("the owner chooses when the server keeps its computer awake, and a member cannot", async () => {
  const owner = await signUp("Owner");
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const member = await signUp("Member", token);
  const { hub } = fakeHub({});
  const asOwner = { context: context(owner, () => Promise.resolve(hub)) };
  const first = await call(appRouter.settings.keepAwake, undefined, asOwner);
  assert.equal(first.mode, "working");
  assert.equal(first.holding, false, "a server that did not start its desk holds nothing");
  const changed = await call(appRouter.settings.setKeepAwake, { mode: "always" }, asOwner);
  assert.equal(changed.mode, "always");
  assert.equal((await call(appRouter.settings.keepAwake, undefined, asOwner)).mode, "always");

  const asMember = { context: context(member, () => Promise.resolve(hub)) };
  await assert.rejects(
    call(appRouter.settings.setKeepAwake, { mode: "off" }, asMember),
    refused("FORBIDDEN"),
  );
  assert.equal((await call(appRouter.settings.keepAwake, undefined, asOwner)).mode, "always");
});
