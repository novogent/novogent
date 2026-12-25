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

import { runAction } from "../bot-calls";
import { BindingError } from "../company/bindings";
import { ToolRefusal } from "../company/desk";
import { botIdOf } from "../company/identity";
import { testGrant } from "../access/access.fixtures";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context } from "../context";
import { appRouter } from "./index";

// The memory and abilities procedures through the real HermesHub and HermesApi, against a stand-in
// `hermes` executable that serves the HTTP API host's answers as the development Hermes (0.23.4)
// gives them, answers `sessions refresh-prompts` as its CLI does, and records every call it gets.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

const FAKE_HERMES = `#!/usr/bin/env node
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
const args = process.argv.slice(2);
if (args.includes("refresh-prompts")) {
  if (process.env.HERMES_FAKE_REFRESH === "fail") process.exit(1);
  appendFileSync(process.env.HERMES_FAKE_LOG, JSON.stringify({ key: "CLI " + args.join(" "), query: {}, body: null, token: false }) + "\\n");
  console.log(JSON.stringify({ epoch: 1, session_id: null, sessions: 1 }));
  process.exit(0);
}
if (args.includes("curator")) {
  appendFileSync(process.env.HERMES_FAKE_LOG, JSON.stringify({ key: "CLI " + args.join(" "), query: {}, body: null, token: false }) + "\\n");
  process.exit(0);
}
if (args.includes("plugins")) {
  appendFileSync(process.env.HERMES_FAKE_LOG, JSON.stringify({ key: "CLI " + args.join(" "), query: {}, body: null, token: false }) + "\\n");
  if (args.includes("list")) console.log(process.env.HERMES_FAKE_PLUGINS ?? "[]");
  process.exit(0);
}
const routes = JSON.parse(process.env.HERMES_FAKE_ROUTES ?? "{}");
const asked = new Set();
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
      token: Boolean(request.headers["x-hermes-session-token"]),
    }) + "\\n");
    const answers = [routes[key] ?? { status: 404, body: { detail: "Not Found" } }].flat();
    const answer = answers.find((a) => (!a.after || asked.has(a.after)) && Object.entries(a.when ?? {}).every(([k, v]) => url.searchParams.get(k) === v));
    asked.add(key);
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
  /** Only once this request came in. */
  after?: string;
}
type Routes = Record<string, Answer | Answer[]>;
const loggedSchema = z.object({
  key: z.string(),
  query: z.record(z.string(), z.string()),
  body: z.unknown(),
  token: z.boolean(),
});

const dir = mkdtempSync(join(tmpdir(), "novogent-knowledge-"));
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

/** A hub whose API host answers `routes`, and the requests it received so far. */
async function fakeHermes(routes: Routes, profiles = ["default", "ada", "bora"]) {
  const log = join(dir, `requests-${(logs += 1)}.jsonl`);
  writeFileSync(log, "");
  process.env.HERMES_FAKE_ROUTES = JSON.stringify(routes);
  process.env.HERMES_FAKE_LOG = log;
  const hub = new HermesHub({ install: { bin, agentDir: dir, home: dir } });
  hubs.push(hub);
  await bindTestProfiles(store.db, hub, profiles);
  const requests = () =>
    readFileSync(log, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => loggedSchema.parse(JSON.parse(line)));
  return { hub, requests, ada: botIdOf(hub, "ada"), bora: botIdOf(hub, "bora") };
}

function context(session: Session | null, hub?: HermesHub): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () =>
      hub ? Promise.resolve(hub) : Promise.reject(new Error("hermes is not installed here")),
  };
}

/** A member an owner lets manage the Bot `botId`. */
async function manager(invitation: string, botId: string): Promise<Session> {
  const session = await signUp(invitation);
  await testGrant(store.db, session.user.id, botId, "manage");
  return session;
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

const refusedWith = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

const fingerprint = (n: number) => n.toString(16).padStart(12, "0");
const longText = "Release notes go out on Fridays. ".repeat(40).trim();

const graph = {
  nodes: [
    { id: "release-notes", kind: "skill", createdBy: "agent" },
    { id: "tone", kind: "skill", createdBy: "learn" },
  ],
  edges: [],
  memory: [
    {
      source: "memory",
      title: "Repo",
      body: "Repo lives in ~/code/app",
      fingerprint: fingerprint(1),
    },
    {
      source: "memory",
      title: "Release",
      body: longText.slice(0, 1200),
      fingerprint: fingerprint(2),
    },
    { source: "profile", title: "Tea", body: "Prefers tea", fingerprint: fingerprint(3) },
  ],
};

const config = {
  memory: {
    memory_enabled: true,
    user_profile_enabled: "false",
    memory_char_limit: 2200,
    user_char_limit: 1375,
    provider: "honcho",
  },
  model: { default: "not for the client" },
};

test("memory.list reads every entry whole, with each kind's room and the memory service", async () => {
  const { hub, requests, bora } = await fakeHermes({
    "GET /api/learning/graph": { body: graph },
    "GET /api/config": { body: config },
    "GET /api/learning/node": {
      body: { ok: true, kind: "memory", id: "x", label: "Release", content: longText },
    },
  });
  const overview = await call(
    appRouter.memory.list,
    { botId: bora },
    { context: context(await signUp(), hub) },
  );
  assert.deepEqual(
    overview.entries.map((e) => [e.id, e.kind, e.text.length]),
    [
      [`memory:memory:0:${fingerprint(1)}`, "work", 24],
      [`memory:memory:1:${fingerprint(2)}`, "work", longText.length],
      [`memory:profile:2:${fingerprint(3)}`, "people", 11],
    ],
  );
  assert.deepEqual(overview.room, {
    work: { used: 24 + 3 + longText.length, limit: 2200, on: true },
    people: { used: 11, limit: 1375, on: false },
  });
  assert.equal(overview.service, "honcho");
  assert.ok(!JSON.stringify(overview).includes("not for the client"));

  const sent = requests();
  assert.ok(sent.every((r) => r.query.profile === "bora" && r.token));
  assert.deepEqual(
    sent.filter((r) => r.key === "GET /api/learning/node").map((r) => r.query.id),
    [`memory:memory:1:${fingerprint(2)}`],
    "only the entry the graph cut short is read again",
  );
});

test("memory.edit sends the new text and turns Hermes's refusals into codes a client acts on", async () => {
  const owner = await signUp();
  const id = `memory:memory:0:${fingerprint(1)}`;
  const ok = await fakeHermes({
    "PUT /api/learning/node": { body: { ok: true, message: "updated memory in MEMORY.md" } },
  });
  assert.deepEqual(
    await call(
      appRouter.memory.edit,
      { botId: ok.ada, id, text: "  Repo moved to ~/code/web  " },
      { context: context(owner, ok.hub) },
    ),
    { saved: true },
  );
  assert.deepEqual(
    ok.requests().map((r) => [r.key, r.body]),
    [
      ["PUT /api/learning/node", { id, content: "Repo moved to ~/code/web" }],
      ["CLI -p ada sessions refresh-prompts --json", null],
    ],
    "the corrected entry is asked into the Bot's next turn",
  );

  const full = await fakeHermes({
    "PUT /api/learning/node": {
      status: 400,
      body: {
        detail: "Replacement would put memory at 2,400/2,200 chars. Shorten the new content.",
      },
    },
  });
  await assert.rejects(
    call(
      appRouter.memory.edit,
      { botId: full.ada, id, text: "long" },
      { context: context(owner, full.hub) },
    ),
    refusedWith("MEMORY_FULL"),
  );

  const stale = await fakeHermes({
    "PUT /api/learning/node": {
      status: 400,
      body: { detail: "memory node id is stale — refresh the graph" },
    },
    "DELETE /api/learning/node": { status: 400, body: { detail: "MEMORY.md not found" } },
  });
  await assert.rejects(
    call(
      appRouter.memory.edit,
      { botId: stale.ada, id, text: "x" },
      { context: context(owner, stale.hub) },
    ),
    refusedWith("MEMORY_CHANGED"),
  );
  await assert.rejects(
    call(appRouter.memory.forget, { botId: stale.ada, id }, { context: context(owner, stale.hub) }),
    refusedWith("MEMORY_CHANGED"),
  );
  assert.ok(
    ![...full.requests(), ...stale.requests()].some((r) => r.key.startsWith("CLI")),
    "a refused change asks for no new instructions",
  );
});

test("a forgotten entry leaves the Bot's next turn, and a refresh Hermes cannot run leaves a save standing", async () => {
  const owner = await signUp();
  const id = `memory:profile:1:${fingerprint(2)}`;
  const forgot = await fakeHermes({
    "DELETE /api/learning/node": { body: { ok: true, message: "deleted memory from USER.md" } },
  });
  assert.deepEqual(
    await call(
      appRouter.memory.forget,
      { botId: forgot.bora, id },
      { context: context(owner, forgot.hub) },
    ),
    { forgotten: true },
  );
  assert.deepEqual(
    forgot.requests().map((r) => r.key),
    ["DELETE /api/learning/node", "CLI -p bora sessions refresh-prompts --json"],
  );

  // A refresh that fails leaves the change on disk for the next new session; the save stands.
  const broken = await fakeHermes({
    "PUT /api/learning/node": { body: { ok: true, message: "updated memory in USER.md" } },
  });
  process.env.HERMES_FAKE_REFRESH = "fail";
  try {
    assert.deepEqual(
      await call(
        appRouter.memory.edit,
        { botId: broken.bora, id, text: "Writes in Turkish." },
        { context: context(owner, broken.hub) },
      ),
      { saved: true },
    );
  } finally {
    delete process.env.HERMES_FAKE_REFRESH;
  }
  assert.deepEqual(
    broken.requests().map((r) => r.key),
    ["PUT /api/learning/node"],
  );
});

test("a Bot Hermes does not know is NOT_FOUND, and a Hermes that cannot start is SERVICE_UNAVAILABLE", async () => {
  const owner = await signUp();
  const unknown = await fakeHermes(
    {
      "GET /api/learning/graph": {
        status: 404,
        body: { detail: "Profile 'gone' does not exist." },
      },
      "GET /api/config": { status: 404, body: { detail: "Profile 'gone' does not exist." } },
    },
    ["default", "ada", "bora", "gone"],
  );
  const asOwner = { context: context(owner, unknown.hub) };
  await assert.rejects(
    call(appRouter.memory.list, { botId: `b~${"0".repeat(32)}` }, asOwner),
    refusedWith("NOT_FOUND"),
  );
  assert.deepEqual(unknown.requests(), [], "an unbound Bot never reaches Hermes");
  await assert.rejects(
    call(appRouter.memory.list, { botId: botIdOf(unknown.hub, "gone") }, asOwner),
    refusedWith("NOT_FOUND"),
  );
  assert.ok(unknown.requests().some((request) => request.query.profile === "gone"));
  await assert.rejects(
    call(appRouter.memory.forgetAll, { botId: unknown.ada }, { context: context(owner) }),
    refusedWith("SERVICE_UNAVAILABLE"),
  );
  await assert.rejects(
    call(appRouter.memory.list, { botId: unknown.ada }, { context: context(null) }),
    refusedWith("UNAUTHORIZED"),
  );
});

test("memory refuses a stale or mismatched Bot before opening its files", async () => {
  const owner = await signUp();
  const botId = `b~${"0".repeat(32)}`;
  for (const [reason, code] of [
    ["unknown", "NOT_FOUND"],
    ["removed", "GONE"],
    ["mismatch", "CONFLICT"],
    ["unreachable", "SERVICE_UNAVAILABLE"],
  ] as const) {
    const hermes = (target?: string) => {
      assert.equal(target, botId);
      return Promise.reject(new BindingError(reason));
    };
    await assert.rejects(
      call(appRouter.memory.forgetAll, { botId }, { context: { ...context(owner), hermes } }),
      refusedWith(code),
    );
  }
});

test("memory.forgetAll resets both files of that Bot only", async () => {
  const { hub, requests, bora } = await fakeHermes({
    "POST /api/memory/reset": { body: { ok: true, deleted: ["MEMORY.md", "USER.md"] } },
  });
  await call(
    appRouter.memory.forgetAll,
    { botId: bora },
    { context: context(await signUp(), hub) },
  );
  assert.deepEqual(
    requests().map((r) => [r.key, r.query.profile, r.body]),
    [
      ["POST /api/memory/reset", "bora", { target: "all" }],
      ["CLI -p bora sessions refresh-prompts --json", undefined, null],
    ],
  );
});

test("know-how says where each skill came from; who started a learned one comes from the graph", async () => {
  const { hub, requests, ada } = await fakeHermes({
    "GET /api/skills": {
      body: [
        {
          name: "release-notes",
          description: "Writes them",
          category: "writing",
          enabled: true,
          locked: false,
          usage: 3,
          provenance: "agent",
        },
        {
          name: "tone",
          description: "",
          category: null,
          enabled: false,
          usage: 0,
          provenance: "agent",
        },
        { name: "scratch", enabled: true, provenance: "agent" },
        {
          name: "arxiv",
          description: "Papers",
          category: "research",
          enabled: true,
          locked: true,
          usage: 0,
          provenance: "bundled",
        },
        { name: "from-hub", enabled: true, provenance: "hub" },
        { name: "mounted", enabled: true, provenance: "external" },
      ],
    },
    "GET /api/learning/graph": { body: graph },
    "GET /api/config": { body: { skills: { auto_load: ["arxiv"], disabled: ["tone"] } } },
    "PUT /api/config": { body: { ok: true } },
    "PUT /api/skills/toggle": { body: { ok: true, name: "tone", enabled: true } },
  });
  const owner = await signUp();
  const skills = await call(
    appRouter.abilities.skills,
    { botId: ada },
    { context: context(owner, hub) },
  );
  assert.deepEqual(
    skills.map((s) => [s.name, s.origin, s.use]),
    [
      ["release-notes", "learned", "needed"],
      ["tone", "taught", "off"],
      ["scratch", "made", "needed"],
      ["arxiv", "builtIn", "always"],
      ["from-hub", "installed", "needed"],
      ["mounted", "company", "needed"],
    ],
  );
  assert.equal(skills.find((s) => s.name === "arxiv")?.locked, true);

  assert.deepEqual(
    await call(
      appRouter.abilities.setSkill,
      { botId: ada, name: "tone", use: "always" },
      { context: context(owner, hub) },
    ),
    { use: "always" },
  );
  assert.deepEqual(
    requests()
      .filter((r) => !r.key.startsWith("GET"))
      .map((r) => [r.key, r.body]),
    [
      ["PUT /api/skills/toggle", { name: "tone", enabled: true }],
      ["PUT /api/config", { config: { skills: { auto_load: ["arxiv", "tone"] } } }],
      ["CLI -p ada sessions refresh-prompts --json", null],
    ],
    "the switch is asked into the Bot's next turn",
  );
});

const writtenSkill = (name: string, description: string, body: string) =>
  `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}\n`;
const skillRow = (name: string, provenance: string, locked = false) => ({
  name,
  enabled: true,
  provenance,
  locked,
});
const skillPath = (name: string) => join(dir, "profiles", "ada", "skills", name, "SKILL.md");

test("a member writes a skill, the change log keeps it and its undo takes it away again", async () => {
  const content = writtenSkill("pricing", "Use it for every quote", "Start from the price list.");
  const { hub, requests, ada } = await fakeHermes({
    "GET /api/skills": [
      { after: "POST /api/skills", body: [skillRow("pricing", "agent")] },
      { body: [] },
    ],
    "POST /api/skills": { body: { success: true, skill_md: skillPath("pricing") } },
    "GET /api/skills/content": { body: { content, path: skillPath("pricing") } },
    "GET /api/learning/graph": { body: { nodes: [], edges: [] } },
    "GET /api/config": { body: { skills: {} } },
    "PUT /api/config": { body: { ok: true } },
    "PUT /api/skills/toggle": { body: { ok: true, enabled: true } },
  });
  const owner = await signUp();
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const as = { context: context(await manager(token, ada), hub) };
  const skill = { botId: ada, name: "pricing", description: "Use it for every quote" };
  const { undo, company } = await call(
    appRouter.abilities.createSkill,
    { ...skill, body: "Start from the price list." },
    as,
  );
  assert.equal(company, false);
  assert.deepEqual(requests().find((r) => r.key === "POST /api/skills")?.body, {
    name: "pricing",
    content,
  });
  const { entries } = await call(appRouter.company.audit, {}, { context: context(owner, hub) });
  assert.deepEqual(
    entries.flatMap((e) => (e.subject === "skill" ? [[e.botId, e.skill, e.kind, e.undoable]] : [])),
    [[ada, "pricing", "created", true]],
  );

  // Someone else saved the skill since this page was opened.
  await assert.rejects(
    call(
      appRouter.abilities.saveSkill,
      { ...skill, body: "Ask first.", version: "0".repeat(16) },
      as,
    ),
    refusedWith("SKILL_CHANGED"),
  );
  await assert.rejects(
    call(
      appRouter.abilities.createSkill,
      { ...skill, name: "long", description: "x".repeat(201), body: "Too long to be read." },
      as,
    ),
    refusedWith("BAD_REQUEST"),
  );

  await call(appRouter.abilities.undoSkillChange, { botId: ada, id: undo }, as);
  assert.ok(requests().some((r) => r.key === "CLI -p ada curator archive pricing"));
  const changes = await call(appRouter.abilities.skillChanges, { botId: ada }, as);
  assert.deepEqual(
    changes.map((change) => [change.kind, change.by, change.undoable]),
    [
      ["removed", "person", false],
      ["created", "person", false],
    ],
  );
});

test("a built-in skill is not rewritten, a locked one not by a Bot, and only the owner shares an installed one", async () => {
  const content = (name: string) => ({
    when: { name },
    body: { content: writtenSkill(name, "Use it", "Do it."), path: skillPath(name) },
  });
  const { hub, requests, ada } = await fakeHermes({
    "GET /api/skills": {
      body: [
        skillRow("arxiv", "bundled"),
        skillRow("from-hub", "hub"),
        skillRow("tone", "agent", true),
      ],
    },
    "GET /api/skills/content": ["arxiv", "from-hub", "tone"].map(content),
    "GET /api/learning/graph": { body: { nodes: [], edges: [] } },
    "GET /api/config": { body: { skills: {} } },
  });
  const owner = await signUp();
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const person = await manager(token, ada);
  await testGrant(store.db, person.user.id, botIdOf(hub, "bora"), "manage");
  const member = { context: context(person, hub) };
  await testGrant(store.db, owner.user.id, ada, "message", "manage");
  const { version, place } = await call(
    appRouter.abilities.skill,
    { botId: ada, name: "arxiv" },
    member,
  );
  assert.equal(place, "fixed");
  await assert.rejects(
    call(
      appRouter.abilities.saveSkill,
      { botId: ada, name: "arxiv", description: "Use it", body: "No.", version },
      member,
    ),
    refusedWith("SKILL_FIXED"),
  );
  await assert.rejects(
    call(
      appRouter.abilities.shareSkill,
      { botId: ada, name: "from-hub", version, with: [botIdOf(hub, "bora")] },
      member,
    ),
    refusedWith("FORBIDDEN"),
  );
  const bot: Context = {
    ...context(null, hub),
    bot: { profile: ada, person: { ...owner.user, superadmin: true } },
  };
  await assert.rejects(
    call(appRouter.abilities.removeSkill, { botId: ada, name: "tone" }, { context: bot }),
    refusedWith("SKILL_FIXED"),
  );
  assert.ok(!requests().some((r) => r.key.startsWith("PUT") || r.key.startsWith("CLI")));
});

test("a member who manages a Bot reads its tool families, and only an owner switches one", async () => {
  const toolsets = [
    {
      name: "web",
      label: "Web Search & Scraping",
      description: "web_search",
      enabled: true,
      configured: false,
      tools: ["web_search"],
    },
    {
      name: "computer_use",
      label: "Computer Use",
      description: "desktop",
      enabled: false,
      configured: true,
      tools: ["computer_use"],
    },
  ];
  const routes: Routes = {
    "GET /api/tools/toolsets": { body: toolsets },
    "GET /api/env": { body: {} },
    "GET /api/tools/toolsets/computer_use/config": {
      body: {
        providers: [
          {
            name: "Driver",
            env_vars: [],
            post_setup: "cua_driver",
            is_active: true,
            status: "needs_setup",
          },
        ],
      },
    },
    "PUT /api/tools/toolsets/computer_use": {
      body: { ok: true, name: "computer_use", enabled: true, post_setup_started: "cua_driver" },
    },
    "PUT /api/tools/toolsets/web": {
      body: { ok: true, name: "web", enabled: false, post_setup_started: null },
    },
  };
  const owner = await signUp();
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const member = await signUp(token);

  const asMember = await fakeHermes(routes);
  await testGrant(store.db, member.user.id, asMember.ada, "manage");
  const memberTools = await call(
    appRouter.abilities.tools,
    { botId: asMember.ada },
    { context: context(member, asMember.hub) },
  );
  assert.deepEqual(
    memberTools.map((t) => [t.name, t.on, t.ready, t.canTurnOn]),
    [
      ["web", true, false, false],
      ["computer_use", false, true, false],
    ],
  );
  await assert.rejects(
    call(
      appRouter.abilities.setTool,
      { botId: asMember.ada, name: "computer_use", on: true },
      { context: context(member, asMember.hub) },
    ),
    refusedWith("FORBIDDEN"),
  );
  assert.ok(
    !asMember.requests().some((r) => r.key.startsWith("PUT")),
    "the refusal never reaches Hermes",
  );

  const asOwner = await fakeHermes(routes);
  const ownerTools = await call(
    appRouter.abilities.tools,
    { botId: asOwner.ada },
    { context: context(owner, asOwner.hub) },
  );
  assert.equal(ownerTools.find((t) => t.name === "computer_use")?.canTurnOn, true);
  assert.deepEqual(
    await call(
      appRouter.abilities.setTool,
      { botId: asOwner.ada, name: "computer_use", on: true },
      { context: context(owner, asOwner.hub) },
    ),
    {
      on: true,
      ready: false,
      settingUp: true,
      why: null,
    },
  );
});

test("a Bot's plugins leave Novogent's own out, and only the superadmin switches or installs one", async () => {
  process.env.HERMES_FAKE_PLUGINS = JSON.stringify([
    { name: "novogent", status: "enabled", version: "0.1.0", source: "git", removed: null },
    {
      name: "qqbot",
      status: "enabled",
      version: "2.0.0",
      description: "QQ adapter",
      source: "catalog:official@91531482",
      removed: null,
    },
    { name: "mine", status: "disabled", version: null, source: "https://example.test/mine.git" },
  ]);
  const owner = await signUp();
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const member = await signUp(token);

  const asMember = await fakeHermes({});
  await testGrant(store.db, member.user.id, asMember.ada, "manage");
  assert.deepEqual(
    await call(
      appRouter.abilities.plugins,
      { botId: asMember.ada },
      { context: context(member, asMember.hub) },
    ),
    [
      {
        name: "qqbot",
        description: "QQ adapter",
        version: "2.0.0",
        on: true,
        fromCatalog: true,
        removed: false,
      },
      {
        name: "mine",
        description: "",
        version: null,
        on: false,
        fromCatalog: false,
        removed: false,
      },
    ],
  );
  await assert.rejects(
    call(
      appRouter.abilities.setPlugin,
      { botId: asMember.ada, name: "mine", on: true },
      { context: context(member, asMember.hub) },
    ),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(
    call(
      appRouter.abilities.pluginInstall,
      { botId: asMember.ada, name: "a11y-lens" },
      { context: context(member, asMember.hub) },
    ),
    refusedWith("FORBIDDEN"),
  );
  assert.ok(
    !asMember.requests().some((r) => / plugins (enable|disable|install) /.test(r.key)),
    "the refusals never reach Hermes",
  );

  const asOwner = await fakeHermes({});
  assert.deepEqual(
    await call(
      appRouter.abilities.setPlugin,
      { botId: asOwner.ada, name: "mine", on: true },
      { context: context(owner, asOwner.hub) },
    ),
    { on: true },
  );
  assert.ok(
    asOwner
      .requests()
      .some((r) => r.key === "CLI -p ada plugins enable mine --no-allow-tool-override"),
    "the owner's switch turns the plugin on without letting it replace Hermes's tools",
  );
  delete process.env.HERMES_FAKE_PLUGINS;
});

// The browser family as Hermes 1.0.5 serves it: a cloud service whose key is a password and whose
// project id is not, and a subscription that signs in elsewhere.
const browserRoutes = (): Routes => ({
  "GET /api/tools/toolsets": {
    body: [
      {
        name: "browser",
        label: "Browser Automation",
        description: "browser_navigate",
        enabled: false,
        configured: false,
        tools: ["browser_navigate"],
      },
    ],
  },
  "GET /api/env": {
    body: {
      BROWSERBASE_API_KEY: { is_set: false, is_password: true },
      BROWSERBASE_PROJECT_ID: { is_set: false, is_password: false },
    },
  },
  "GET /api/tools/toolsets/browser/config": {
    body: {
      providers: [
        {
          name: "Browserbase",
          tag: "Cloud browser",
          env_vars: [
            { key: "BROWSERBASE_API_KEY", prompt: "Browserbase API key", is_set: false },
            { key: "BROWSERBASE_PROJECT_ID", prompt: "Browserbase project ID", is_set: false },
          ],
          is_active: false,
          status: "needs_keys",
        },
        {
          name: "Nous Subscription",
          env_vars: [],
          is_active: true,
          status: "needs_auth",
        },
      ],
    },
  },
  "PUT /api/tools/toolsets/browser/env": { body: { ok: true } },
  "PUT /api/tools/toolsets/browser/provider": { body: { ok: true } },
  "PUT /api/tools/toolsets/browser": {
    body: { ok: true, name: "browser", enabled: true, post_setup_started: null },
  },
});

test("a tool family's service is set up by the owner; a Bot sets only what is not a secret", async () => {
  const owner = await signUp();
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const member = await signUp(token);
  const asBot = (hub: HermesHub): Context => ({
    ...context(null, hub),
    bot: { profile: botIdOf(hub, "ada"), person: owner.user },
  });

  const read = await fakeHermes(browserRoutes());
  await testGrant(store.db, member.user.id, read.ada, "manage");
  await testGrant(store.db, owner.user.id, read.ada, "message");
  const setup = await call(
    appRouter.abilities.toolSetup,
    { botId: read.ada, name: "browser" },
    { context: context(member, read.hub) },
  );
  assert.deepEqual(
    setup.services.map((s) => [s.name, s.state, s.fields.map((f) => [f.key, f.secret])]),
    [
      [
        "Browserbase",
        "values",
        [
          ["BROWSERBASE_API_KEY", true],
          ["BROWSERBASE_PROJECT_ID", false],
        ],
      ],
      ["Nous Subscription", "elsewhere", []],
    ],
  );
  await assert.rejects(
    call(
      appRouter.abilities.toolSetup,
      { botId: read.ada, name: "tts" },
      { context: context(member, read.hub) },
    ),
    (error: unknown) =>
      error instanceof ORPCError &&
      error.code === "SET_UP_ELSEWHERE" &&
      error.message.includes("voice.choose"),
  );

  const choice = { botId: read.ada, name: "browser", service: "Browserbase", turnOn: true };
  await assert.rejects(
    call(
      appRouter.abilities.setUpTool,
      { ...choice, values: { BROWSERBASE_PROJECT_ID: "proj-1" } },
      { context: context(member, read.hub) },
    ),
    refusedWith("FORBIDDEN"),
  );

  const bot = await fakeHermes(browserRoutes());
  const fakeKey = randomBytes(12).toString("hex");
  await assert.rejects(
    runAction(
      { db: store.db, hermes: () => Promise.resolve(bot.hub), trustedOrigins: [] },
      { profile: bot.ada, person: owner.user },
      {
        action: "abilities.setUpTool",
        input: { ...choice, values: { BROWSERBASE_API_KEY: fakeKey, BROWSERBASE_PROJECT_ID: "p" } },
      },
    ),
    (error: unknown) =>
      error instanceof ToolRefusal &&
      error.message.includes("values.BROWSERBASE_API_KEY is a secret") &&
      !error.message.includes(fakeKey),
  );
  await assert.rejects(
    call(
      appRouter.abilities.setUpTool,
      { ...choice, values: { FIRECRAWL_API_URL: "https://firecrawl.example.test" } },
      { context: asBot(bot.hub) },
    ),
    (error: unknown) =>
      error instanceof ORPCError && error.message.includes("values.FIRECRAWL_API_URL"),
  );
  // A key the Bot made goes through; the address beside it is still the person's to give.
  const handed = (secrets: Record<string, string>) =>
    runAction(
      { db: store.db, hermes: () => Promise.resolve(made.hub), trustedOrigins: [] },
      { profile: made.ada, person: owner.user },
      { action: "abilities.setUpTool", input: { ...choice, botId: made.ada }, secrets },
    );
  const made = await fakeHermes(browserRoutes());
  await assert.rejects(handed({ "values.FIRECRAWL_API_URL": "https://firecrawl.example.test" }));
  assert.ok(!made.requests().some((r) => r.key.startsWith("PUT")));
  await handed({ "values.BROWSERBASE_API_KEY": fakeKey });
  assert.deepEqual(
    made.requests().find((r) => r.key === "PUT /api/tools/toolsets/browser/env")?.body,
    { env: { BROWSERBASE_API_KEY: fakeKey } },
  );
  assert.ok(
    !bot.requests().some((r) => r.key.startsWith("PUT")),
    "neither a Bot's secret value nor its address for one reaches Hermes",
  );
  assert.deepEqual(
    await call(
      appRouter.abilities.setUpTool,
      { ...choice, values: { BROWSERBASE_PROJECT_ID: "proj-1" } },
      { context: asBot(bot.hub) },
    ),
    { on: false, ready: false, settingUp: false, why: null },
  );
  assert.deepEqual(
    bot
      .requests()
      .filter((r) => r.key.startsWith("PUT"))
      .map((r) => [r.key, r.body]),
    [
      ["PUT /api/tools/toolsets/browser/env", { env: { BROWSERBASE_PROJECT_ID: "proj-1" } }],
      ["PUT /api/tools/toolsets/browser/provider", { provider: "Browserbase" }],
      ["PUT /api/tools/toolsets/browser", { enabled: true }],
    ],
    "a Bot's own value for a field that is not a secret is written, the service picked, the family on",
  );
  await assert.rejects(
    call(
      appRouter.abilities.setUpTool,
      { ...choice, name: "image_gen" },
      { context: context(owner, bot.hub) },
    ),
    (error: unknown) =>
      error instanceof ORPCError &&
      error.code === "SET_UP_ELSEWHERE" &&
      error.message.includes("accounts.setPictures"),
  );
});
