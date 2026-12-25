import { FAKE_HERMES } from "../company/policy.fixtures";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, afterEach, beforeEach, test } from "node:test";

import { createAuth, type Session } from "@novogent/auth";
import { createInvitation } from "@novogent/auth/invitations";
import { auditEntry, decision } from "@novogent/db/schema/company";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { BOT_HUES } from "@novogent/tokens";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { testGrant, testPerson } from "../access/access.fixtures";
import { authorityOf, recordAuthority } from "../access/authority";
import { keepAnswerPatterns, recordAnswer } from "../company/answers";
import { handlePluginCall, openToolChannel, type ToolChannel } from "../company/channel";
import { NotUndoable } from "../company/audit";
import { setAutonomy } from "../company/autonomy";
import { decisionDesk } from "../company/decisions";
import { writePromptFile } from "../company/files";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { recordInstructions, replacedInstructions } from "../company/instructions";
import {
  CONDUCT_MAX_CHARS,
  DEFAULT_POLICY,
  readPolicy,
  renderConduct,
  renderPolicy,
  changePolicy,
} from "../company/policy";
import { reportDesk } from "../company/reports";
import type { Context } from "../context";
import { POLICY_MAX_CHARS, type OperatingPolicy } from "../schemas/company";
import { companyRouter } from "./company";
import { settingsRouter } from "./settings";

// The company layer's policy, audit log and Bot channel through their real callers: the procedures
// with sessions better-auth's own sign-up opened, and the HermesHub against a stand-in `hermes`
// that serves the API host's config route and answers `sessions refresh-prompts` the way the
// development Hermes (0.23.4) does, recording every call. Nothing reaches a real Hermes.

const env = {
  NODE_ENV: "test",
  BETTER_AUTH_URL: "http://localhost:5731",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  CORS_ORIGIN: "http://localhost:5732",
} as const;

const loggedSchema = z.object({
  key: z.string(),
  profile: z.string().nullable(),
  body: z.unknown().optional(),
});

const dir = mkdtempSync(join(tmpdir(), "novogent-company-"));
const bin = join(dir, "hermes.mjs");
writeFileSync(bin, FAKE_HERMES);
chmodSync(bin, 0o755);
after(() => rmSync(dir, { recursive: true, force: true }));

let store: TestDatabase;
let auth: ReturnType<typeof createAuth>;
let hubs: HermesHub[] = [];
let runs = 0;

beforeEach(() => {
  store = createTestDatabase();
  auth = createAuth(env, store.db);
});
afterEach(() => {
  for (const hub of hubs) hub.close();
  hubs = [];
  delete process.env.HERMES_FAKE_REFUSE;
  store.close();
});

/** A hub on the stand-in, with its own Hermes root, whose calls `requests()` reads back. */
async function fakeHermes(bots = ["default", "ada", "bora"]) {
  runs += 1;
  const home = join(dir, `home-${runs}`);
  const log = join(dir, `requests-${runs}.jsonl`);
  writeFileSync(log, "");
  process.env.HERMES_FAKE_LOG = log;
  const hub = new HermesHub({ install: { bin, agentDir: dir, home } });
  // The stand-in serves no gateway; the Bots are listed here instead.
  await bindTestProfiles(store.db, hub, bots);
  hubs.push(hub);
  const requests = () =>
    readFileSync(log, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => loggedSchema.parse(JSON.parse(line)));
  return { hub, home, requests };
}

function context(session: Session | null, hub?: HermesHub): Context {
  return {
    session,
    db: store.db,
    trustedOrigins: [],
    hermes: () => (hub ? Promise.resolve(hub) : Promise.reject(new Error("No Hermes here"))),
  };
}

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

/** The superadmin (the first account) and a member they invited. */
async function people() {
  const owner = await signUp(undefined, "Owner");
  const { token } = await createInvitation(store.db, { createdBy: owner.user.id });
  const member = await signUp(token, "Member");
  return { owner, member };
}

const refusedWith = (code: string) => (error: unknown) =>
  error instanceof ORPCError && error.code === code;

const withPolicy = (changes: Partial<OperatingPolicy>): OperatingPolicy => ({
  ...DEFAULT_POLICY,
  ...changes,
});

async function revisionFor(policy: OperatingPolicy) {
  return { policy, updatedAt: (await readPolicy(store.db)).updatedAt?.getTime() ?? null };
}

test("a stale policy editor cannot replace a newer decision or record a change", async () => {
  const { owner } = await people();
  const options = { context: context(owner) };
  const draft = await revisionFor(withPolicy({ holdSends: true }));
  const first = await call(companyRouter.setPolicy, draft, options);
  assert.notEqual(first.view.updatedAt, null);
  const revised = { policy: DEFAULT_POLICY, updatedAt: first.view.updatedAt };
  const second = await call(companyRouter.setPolicy, revised, options);
  assert.notEqual(second.view.updatedAt, first.view.updatedAt);
  const before = await call(companyRouter.audit, {}, options);
  await assert.rejects(call(companyRouter.setPolicy, draft, options), refusedWith("CONFLICT"));
  await assert.rejects(call(companyRouter.setPolicy, revised, options), refusedWith("CONFLICT"));
  assert.deepEqual(await call(companyRouter.policy, undefined, options), second.view);
  assert.deepEqual(await call(companyRouter.audit, {}, options), before);
});

test("a save that does not say whether only plans are used is refused and changes nothing", async () => {
  const { owner } = await people();
  const options = { context: context(owner) };
  const kept = withPolicy({ plansOnly: true });
  await changePolicy(store.db, { kind: "person", id: owner.user.id }, kept, null);
  const { plansOnly: _, ...older } = withPolicy({ holdSends: true });
  const { updatedAt } = await revisionFor(kept);
  await assert.rejects(
    call(companyRouter.setPolicy, { policy: older as OperatingPolicy, updatedAt }, options),
    refusedWith("BAD_REQUEST"),
  );
  assert.deepEqual((await readPolicy(store.db)).policy, kept);
});

test("everyone reads the default policy, which fits Hermes's prompt section and names every topic", async () => {
  const { member } = await people();
  const view = await call(companyRouter.policy, undefined, { context: context(member) });
  assert.deepEqual(view.policy, DEFAULT_POLICY);
  assert.equal(view.updatedAt, null);
  assert.ok(view.chars > 0 && view.chars <= POLICY_MAX_CHARS);
  const text = renderPolicy(DEFAULT_POLICY);
  for (const words of ["recurring commitment", "Legal and identity", "accounts", "goals"])
    assert.match(text, new RegExp(words));
  assert.match(text, /\$50\.00/);
  assert.match(text, /record_decision/);
  assert.match(text, /Nobody has to approve it first/);
});

test("the company's colour: a palette hue kept from the first read, or a hex of the owner's own, which only the owner changes", async () => {
  const { owner, member } = await people();
  const first = await call(companyRouter.appearance, undefined, { context: context(member) });
  assert.ok((BOT_HUES as readonly number[]).includes(first.hue));
  assert.equal(first.colour, null);
  assert.equal(first.logo, null);
  assert.equal(first.name, null);
  assert.deepEqual(
    await call(companyRouter.appearance, undefined, { context: context(owner) }),
    first,
  );

  const next = BOT_HUES.find((hue) => hue !== first.hue) ?? first.hue;
  await assert.rejects(
    call(companyRouter.setAppearance, { hue: next, colour: null }, { context: context(member) }),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(
    call(
      companyRouter.setAppearance,
      { hue: first.hue + 1, colour: null },
      { context: context(owner) },
    ),
    refusedWith("BAD_REQUEST"),
  );
  await assert.rejects(
    call(
      companyRouter.setAppearance,
      { hue: next, colour: "rgb(14, 165, 233)" },
      { context: context(owner) },
    ),
    refusedWith("BAD_REQUEST"),
  );
  const own = { hue: next, colour: "#0ea5e9" };
  await call(companyRouter.setAppearance, own, { context: context(owner) });
  assert.deepEqual(await call(companyRouter.appearance, undefined, { context: context(member) }), {
    ...own,
    name: null,
    logo: null,
  });
});

test("the company's name: only the owner gives one, trimmed, up to 80 characters, and the colour stays", async () => {
  const { owner, member } = await people();
  await assert.rejects(
    call(companyRouter.setName, { name: "Corner Coffee" }, { context: context(member) }),
    refusedWith("FORBIDDEN"),
  );
  for (const name of ["   ", "x".repeat(81)])
    await assert.rejects(
      call(companyRouter.setName, { name }, { context: context(owner) }),
      refusedWith("BAD_REQUEST"),
    );
  const own = { hue: BOT_HUES[0], colour: "#0ea5e9" };
  await call(companyRouter.setAppearance, own, { context: context(owner) });
  const named = await call(
    companyRouter.setName,
    { name: "  Corner Coffee " },
    { context: context(owner) },
  );
  assert.equal(named.name, "Corner Coffee");
  assert.deepEqual(await call(companyRouter.appearance, undefined, { context: context(member) }), {
    ...own,
    name: "Corner Coffee",
    logo: null,
  });
  await call(companyRouter.setName, { name: null }, { context: context(owner) });
  assert.equal(
    (await call(companyRouter.appearance, undefined, { context: context(owner) })).name,
    null,
  );
});

test("the company's logo: only the owner gives one, only a small raster picture, and the colour stays", async () => {
  const { owner, member } = await people();
  const logo =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
  await assert.rejects(
    call(companyRouter.setLogo, { logo }, { context: context(member) }),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(
    call(
      companyRouter.setLogo,
      { logo: `data:image/svg+xml;base64,${btoa("<svg/>")}` },
      { context: context(owner) },
    ),
    refusedWith("BAD_REQUEST"),
  );
  const look = await call(companyRouter.setLogo, { logo }, { context: context(owner) });
  assert.equal(look.logo, logo);
  const own = { hue: look.hue, colour: "#0ea5e9" };
  await call(companyRouter.setAppearance, own, { context: context(owner) });
  assert.deepEqual(await call(companyRouter.appearance, undefined, { context: context(member) }), {
    ...own,
    name: null,
    logo,
  });
  await call(companyRouter.setLogo, { logo: null }, { context: context(owner) });
  assert.equal(
    (await call(companyRouter.appearance, undefined, { context: context(owner) })).logo,
    null,
  );
});

test("the company's time zone is the server's until the owner, and only the owner, picks a known one", async () => {
  const { owner, member } = await people();
  const clock = () => call(settingsRouter.clock, undefined, { context: context(member) });
  const { zone, company } = await clock();
  assert.equal(company, zone);
  const pick = (timeZone: string, by = owner) =>
    call(companyRouter.setTimeZone, { timeZone }, { context: context(by) });
  await assert.rejects(pick("Asia/Tokyo", member), refusedWith("FORBIDDEN"));
  await assert.rejects(pick("Mars/Olympus"), refusedWith("BAD_REQUEST"));
  await pick("Asia/Tokyo");
  assert.deepEqual(await clock(), { zone, company: "Asia/Tokyo" });
});

test("a member's change is refused; the superadmin's is recorded with its actor and reaches every Bot", async () => {
  const { owner, member } = await people();
  const { hub, home, requests } = await fakeHermes();
  const next = withPolicy({
    spendLimitCents: 12_000,
    approvalMode: "manual",
    holdSends: true,
    closedList: [
      ...DEFAULT_POLICY.closedList.map((item) =>
        item.id === "legal" ? { ...item, on: false } : item,
      ),
      { id: "own-press01", text: "Anything said to the press.", on: true },
    ],
  });
  await assert.rejects(
    call(companyRouter.setPolicy, await revisionFor(next), { context: context(member, hub) }),
    refusedWith("FORBIDDEN"),
  );

  const result = await call(companyRouter.setPolicy, await revisionFor(next), {
    context: context(owner, hub),
  });
  assert.deepEqual(result.view.policy, next);
  assert.equal(result.view.updatedBy, "Owner");
  assert.deepEqual(result.applied, { written: true, everyBot: true, failed: [] });

  const file = readFileSync(join(home, "novogent", "operating-policy.md"), "utf8");
  assert.match(file, /\$120\.00/);
  assert.match(file, /Anything said to the press\./);
  assert.doesNotMatch(file, /Legal and identity/);
  assert.match(file, /waits as a draft/);
  const held = readFileSync(join(home, "novogent", "held-sends.json"), "utf8");
  assert.deepEqual(JSON.parse(held), { hold: true });

  const calls = requests();
  const approvals = calls.filter((entry) => entry.key === "PUT /api/config");
  assert.deepEqual(approvals.map((entry) => entry.profile).sort(), ["ada", "bora", "default"]);
  for (const entry of approvals)
    assert.deepEqual(entry.body, { config: { approvals: { mode: "manual" } } });
  const refreshed = calls.filter((entry) => entry.key === "refresh");
  assert.deepEqual(refreshed.map((entry) => entry.profile).sort(), ["ada", "bora", "default"]);

  await assert.rejects(
    call(companyRouter.audit, {}, { context: context(member) }),
    refusedWith("FORBIDDEN"),
  );
  const log = await call(companyRouter.audit, {}, { context: context(owner) });
  assert.equal(log.entries.length, 1);
  const [entry] = log.entries;
  assert.equal(entry?.subject, "policy");
  if (entry?.subject !== "policy") return;
  assert.deepEqual(entry.actor, { kind: "person", id: owner.user.id, name: "Owner" });
  assert.deepEqual(entry.fields.sort(), [
    "approvalMode",
    "closedList",
    "holdSends",
    "spendLimitCents",
  ]);
  assert.equal(entry?.undoable, true);

  const changes = await store.db.select().from(decision).where(eq(decision.kind, "change"));
  assert.equal(changes.length, 1);
  assert.equal(changes[0]?.choice, "manual");
  assert.equal(changes[0]?.actorId, owner.user.id);
  assert.deepEqual(changes[0]?.data, {
    field: "approvalMode",
    before: "off",
    after: "manual",
    entry: entry?.id,
  });
});

test("saving the same policy writes nothing, and a policy too long for the prompt is refused", async () => {
  const { owner } = await people();
  const same = await call(companyRouter.setPolicy, await revisionFor(DEFAULT_POLICY), {
    context: context(owner),
  });
  assert.equal(same.applied, null);
  assert.equal(
    (await call(companyRouter.audit, {}, { context: context(owner) })).entries.length,
    0,
  );

  const crowded = withPolicy({
    closedList: [
      ...DEFAULT_POLICY.closedList,
      ...Array.from({ length: 16 }, (_, index) => ({
        id: `own-topic${String(index).padStart(2, "0")}`,
        text: "x".repeat(200),
        on: true,
      })),
    ],
  });
  await assert.rejects(
    call(companyRouter.setPolicy, await revisionFor(crowded), { context: context(owner) }),
    (error: unknown) =>
      refusedWith("TOO_LONG")(error) &&
      error instanceof ORPCError &&
      z.object({ max: z.number() }).parse(error.data).max === POLICY_MAX_CHARS,
  );
  assert.equal(
    (await call(companyRouter.audit, {}, { context: context(owner) })).entries.length,
    0,
  );
});

test("a built-in topic cannot be dropped, and own topics need their words", async () => {
  const { owner } = await people();
  const missing = withPolicy({ closedList: DEFAULT_POLICY.closedList.slice(1) });
  await assert.rejects(
    call(companyRouter.setPolicy, await revisionFor(missing), { context: context(owner) }),
    refusedWith("BAD_REQUEST"),
  );
  const wordless = withPolicy({
    closedList: [...DEFAULT_POLICY.closedList, { id: "own-empty01", text: "  ", on: true }],
  });
  await assert.rejects(
    call(companyRouter.setPolicy, await revisionFor(wordless), { context: context(owner) }),
    refusedWith("BAD_REQUEST"),
  );
});

test("undo restores the latest change as a change of its own; an older one is refused; undo of an undo redoes", async () => {
  const { owner, member } = await people();
  const first = withPolicy({ spendLimitCents: 1_000 });
  const second = withPolicy({
    spendLimitCents: 2_000,
    levels: { act: "Refunds under ten dollars", record: null },
  });
  await call(companyRouter.setPolicy, await revisionFor(first), { context: context(owner) });
  await call(companyRouter.setPolicy, await revisionFor(second), { context: context(owner) });
  const [latest, older] = (await call(companyRouter.audit, {}, { context: context(owner) }))
    .entries;
  assert.ok(latest && older);
  assert.equal(older.undoable, false);

  await assert.rejects(
    call(companyRouter.undo, { id: latest.id }, { context: context(member) }),
    refusedWith("FORBIDDEN"),
  );
  await assert.rejects(
    call(companyRouter.undo, { id: older.id }, { context: context(owner) }),
    refusedWith("NOT_UNDOABLE"),
  );
  await assert.rejects(
    call(companyRouter.undo, { id: "no-such-entry" }, { context: context(owner) }),
    refusedWith("NOT_FOUND"),
  );

  const undone = await call(companyRouter.undo, { id: latest.id }, { context: context(owner) });
  assert.equal(undone.subject, "policy");
  if (undone.subject !== "policy") return;
  assert.deepEqual(undone.view.policy, first);
  // Hermes cannot be reached here: the record is written and the miss reported.
  assert.deepEqual(undone.applied, { written: false, everyBot: false, failed: [] });

  const log = (await call(companyRouter.audit, {}, { context: context(owner) })).entries;
  assert.equal(log.length, 3);
  assert.equal(log[0]?.undoes, latest.id);
  assert.equal(log[0]?.undoable, true);
  assert.equal(log[1]?.undone, true);

  const undo = log[0];
  assert.ok(undo);
  const redone = await call(companyRouter.undo, { id: undo.id }, { context: context(owner) });
  assert.equal(redone.subject, "policy");
  if (redone.subject !== "policy") return;
  assert.deepEqual(redone.view.policy, second);
});

test("the audit log pages newest first with a cursor", async () => {
  const { owner } = await people();
  for (const cents of [100, 200, 300])
    await call(companyRouter.setPolicy, await revisionFor(withPolicy({ spendLimitCents: cents })), {
      context: context(owner),
    });
  const first = await call(companyRouter.audit, { limit: 2 }, { context: context(owner) });
  assert.equal(first.entries.length, 2);
  assert.ok(first.next);
  const second = await call(
    companyRouter.audit,
    { limit: 2, cursor: first.next },
    { context: context(owner) },
  );
  assert.equal(second.entries.length, 1);
  assert.equal(second.next, null);
  const ids = [...first.entries, ...second.entries].map((entry) => entry.id);
  assert.equal(new Set(ids).size, 3);
});

test("a Bot whose Hermes setting cannot be written is named, and the others still change", async () => {
  const { owner } = await people();
  const { hub, requests } = await fakeHermes();
  process.env.HERMES_FAKE_REFUSE = "bora";
  const result = await call(
    companyRouter.setPolicy,
    await revisionFor(withPolicy({ approvalMode: "smart" })),
    {
      context: context(owner, hub),
    },
  );
  assert.deepEqual(result.applied, {
    written: true,
    everyBot: true,
    failed: [botIdOf(hub, "bora")],
  });
  const written = requests().filter((entry) => entry.key === "PUT /api/config");
  assert.deepEqual(written.map((entry) => entry.profile).sort(), ["ada", "default"]);
});

test("a Bot in an owner's turn makes the approval mode stricter, never looser, by a change or an undo", async () => {
  const { owner } = await people();
  const { hub } = await fakeHermes();
  await testGrant(store.db, owner.user.id, botIdOf(hub, "ada"), "message");
  const asBot: Context = {
    ...context(null, hub),
    bot: { profile: botIdOf(hub, "ada"), person: owner.user },
  };
  const looser = (error: unknown) =>
    refusedWith("FORBIDDEN")(error) &&
    error instanceof ORPCError &&
    /Only a person makes the approval mode looser/.test(error.message);

  await call(companyRouter.setPolicy, await revisionFor(withPolicy({ approvalMode: "smart" })), {
    context: asBot,
  });
  await call(companyRouter.setPolicy, await revisionFor(withPolicy({ approvalMode: "manual" })), {
    context: asBot,
  });
  await assert.rejects(
    call(companyRouter.setPolicy, await revisionFor(withPolicy({ approvalMode: "off" })), {
      context: asBot,
    }),
    looser,
  );
  const [latest] = (await call(companyRouter.audit, {}, { context: context(owner) })).entries;
  assert.ok(latest);
  await assert.rejects(call(companyRouter.undo, { id: latest.id }, { context: asBot }), looser);

  const view = await call(
    companyRouter.setPolicy,
    await revisionFor(withPolicy({ approvalMode: "off" })),
    {
      context: context(owner),
    },
  );
  assert.equal(view.view.policy.approvalMode, "off");
});

test("the reviews run with the owner who chose their Bot", async () => {
  const { owner } = await people();
  const { hub } = await fakeHermes();
  const reviewBot = botIdOf(hub, "ada");
  const choose = async () =>
    call(companyRouter.setPolicy, await revisionFor(withPolicy({ reviewBot })), {
      context: context(owner, hub),
    });
  assert.equal((await choose()).view.policy.reviewBot, reviewBot);
  assert.equal(await authorityOf(store.db, { kind: "reviews", botId: reviewBot }), owner.user.id);
});

test("the log lists a step allowed for good, which any owner takes back, and no other answer", async () => {
  const { owner, member } = await people();
  const { hub } = await fakeHermes();
  const ada = botIdOf(hub, "ada");
  let allowlist = ["rm -rf", "git push --force"];
  hub.api.request = async (method, path, { schema, body }) => {
    if (path === "/api/config" && method === "PUT")
      allowlist = z
        .object({ config: z.object({ command_allowlist: z.array(z.string()) }) })
        .parse(body).config.command_allowlist;
    return schema.parse(method === "GET" ? { command_allowlist: allowlist } : { ok: true });
  };
  const answered = (approvalId: string, choice: "once" | "always") =>
    recordAnswer(store.db, member.user.id, {
      botId: ada,
      topic: null,
      ask: {
        kind: "approval",
        id: approvalId,
        sessionId: "s1",
        choices: ["once", "always", "deny"],
        target: "command",
        command: "rm -rf build",
      },
      answer: { kind: "approval", choice },
      approvalId,
    });
  const once = await answered("p1", "once");
  const always = await answered("p2", "always");
  await keepAnswerPatterns(store.db, ada, { request: "p2", patterns: ["rm -rf"] });
  const listed = async () =>
    (await call(companyRouter.audit, {}, { context: context(owner) })).entries.filter(
      ({ subject }) => subject === "answer",
    );
  const [entry, ...others] = await listed();
  assert.ok(entry?.subject === "answer");
  assert.deepEqual(
    [entry.id, entry.botId, entry.kind, entry.asked, entry.undoable, others.length],
    [always.id, ada, "approval", "rm -rf build", true, 0],
  );

  const undo = (id: string, by: Context) => call(companyRouter.undo, { id }, { context: by });
  await testGrant(store.db, owner.user.id, ada, "message");
  const asBot = { ...context(null, hub), bot: { profile: ada, person: owner.user } };
  await assert.rejects(undo(always.id, asBot), refusedWith("FORBIDDEN"));
  await assert.rejects(undo(once.id, context(owner, hub)), refusedWith("NOT_UNDOABLE"));
  assert.equal(allowlist.length, 2);
  assert.deepEqual(await undo(always.id, context(owner, hub)), { subject: "answer" });
  assert.deepEqual(allowlist, ["git push --force"]);
  assert.ok((await listed()).every((each) => !each.undoable));
});

test("the log says which senders a restore closed, and nothing there lets them in again", async () => {
  const { owner } = await people();
  const closed = {
    senders: [{ profile: "ada", platform: "telegram", userId: "12345" }],
    settings: [{ profile: "ada", key: "TELEGRAM_ALLOW_ALL_USERS" }],
    webhooks: ["orders"],
  };
  await store.db.insert(auditEntry).values({
    id: "restored-1",
    actorKind: "system",
    subject: "restoredSenders",
    subjectId: "restore",
    before: closed,
  });
  const [entry] = (await call(companyRouter.audit, {}, { context: context(owner) })).entries;
  assert.ok(entry?.subject === "restoredSenders");
  assert.deepEqual(
    { senders: entry.senders, settings: entry.settings, webhooks: entry.webhooks },
    closed,
  );
  assert.equal(entry.undoable, false);
  await assert.rejects(
    call(companyRouter.undo, { id: entry.id }, { context: context(owner) }),
    refusedWith("NOT_UNDOABLE"),
  );
});

test("a Bot reverses a decision on a card for the person who asked it to", async () => {
  const { owner } = await people();
  const { hub } = await fakeHermes();
  const ada = botIdOf(hub, "ada");
  await testGrant(store.db, owner.user.id, ada, "message", "assign");
  await store.db.insert(decision).values({
    id: "on-card",
    kind: "decision",
    actorKind: "bot",
    actorId: ada,
    botId: ada,
    cardId: "card-7",
    title: "Chose the cheaper host",
    level: 2,
    status: "settled",
  });
  const asBot = { ...context(null, hub), bot: { profile: ada, person: owner.user } };
  await call(companyRouter.reverse, { id: "on-card" }, { context: asBot });
  await decisionDesk({ db: store.db, hermes: async () => hub }).idle();
  const [made] = await store.db.select().from(decision).where(eq(decision.reverses, "on-card"));
  assert.deepEqual([made?.actorKind, made?.actorId], ["bot", ada]);
});

/** A request the plugin would send, from this machine unless `remote` says otherwise. */
function toolCall(
  channel: ToolChannel | null,
  name: string,
  body: unknown,
  options: {
    hub?: HermesHub;
    token?: string | null;
    remote?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const token = options.token === undefined ? channel?.token : options.token;
  const request = new Request(`http://127.0.0.1:5731/plugin/tools/${name}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    body: JSON.stringify(body),
  });
  return handlePluginCall(
    request,
    { kind: "tool", name },
    {
      remote: options.remote ?? "127.0.0.1",
      channel,
      services: {
        markdown: () => assert.fail("Unexpected reply"),
        viewNamed: () => assert.fail("Unexpected view"),
        server: {
          db: store.db,
          hermes: () =>
            options.hub
              ? Promise.resolve(options.hub)
              : Promise.reject(new Error("These calls never reach Hermes")),
          trustedOrigins: [],
        },
      },
    },
  );
}

test("the channel file is the server's alone, and only a call from this machine with its token reaches a tool", async () => {
  const { hub, home } = await fakeHermes();
  const channel = await openToolChannel(hub, { port: 5731 });
  const file = join(home, "novogent", "server.json");
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), {
    url: "http://127.0.0.1:5731",
    token: channel.token,
    pid: process.pid,
  });

  const ada = botIdOf(hub, "ada");
  const valid = { profile: "ada", args: { title: "Chose the cheaper host", level: 2 } };
  assert.equal((await toolCall(channel, "record_decision", valid, { token: null })).status, 401);
  assert.equal((await toolCall(channel, "record_decision", valid, { token: "x" })).status, 401);
  assert.equal((await toolCall(null, "record_decision", valid)).status, 401);
  assert.equal(
    (await toolCall(channel, "record_decision", valid, { remote: "192.168.1.20" })).status,
    403,
  );
  assert.equal(
    (
      await toolCall(channel, "record_decision", valid, {
        headers: { "cf-connecting-ip": "203.0.113.9" },
      })
    ).status,
    403,
  );
  for (const key of [
    "origin",
    "cookie",
    "forwarded",
    "x-forwarded-host",
    "x-real-ip",
    "x-forwarded-proto",
  ]) {
    const response = await toolCall(channel, "record_decision", valid, {
      headers: { [key]: "relayed" },
    });
    assert.equal(response.status, 403);
  }
  for (const key of ["botId", "installation", "person", "submission"]) {
    const response = await toolCall(channel, "record_decision", { ...valid, [key]: "supplied" });
    assert.equal(response.status, 422);
  }
  assert.equal((await toolCall(channel, "delete_everything", valid)).status, 404);

  const wrong = await toolCall(channel, "record_decision", { profile: "ada", args: { level: 5 } });
  assert.equal(wrong.status, 422);
  const refusal = z.object({ ok: z.literal(false), error: z.string() }).parse(await wrong.json());
  assert.match(refusal.error, /(^|; )title: missing(;|$)/, "a field is named as the Bot wrote it");
  assert.match(refusal.error, /(^|; )level: /);
  assert.equal(
    (await toolCall(channel, "record_decision", { profile: "-p ada", args: {} })).status,
    422,
  );

  const run = await cardRun(hub, "t_host");
  const answered = await toolCall(channel, "record_decision", { ...valid, run }, { hub });
  assert.equal(answered.status, 200);
  const { result } = z
    .object({
      ok: z.literal(true),
      result: z.object({ id: z.string(), recorded: z.literal(true), bot: z.literal(ada) }),
    })
    .parse(await answered.json());
  const [row] = await store.db.select().from(decision).where(eq(decision.id, result.id));
  assert.equal(row?.kind, "decision");
  assert.equal(row?.botId, ada);
  assert.equal(row?.actorKind, "bot");
  assert.equal(row?.title, "Chose the cheaper host");
  assert.equal(row?.level, 2);

  await channel.close();
  await channel.check();
  assert.equal(channel.holding(), false);
  assert.equal(existsSync(file), false);
});

test("one running server holds the channel file: a later one waits, a test stack takes it, and a gone holder is replaced", async () => {
  const { hub, home } = await fakeHermes();
  const file = join(home, "novogent", "server.json");
  const quiet = { checkMs: 60_000 };
  const first = await openToolChannel(hub, { port: 5740, ...quiet });
  assert.equal(first.holding(), true);

  // A server started while the holder runs (a development server restarting) waits.
  const waiting = await openToolChannel(hub, { port: 5741, ...quiet });
  assert.equal(waiting.holding(), false);
  assert.match(readFileSync(file, "utf8"), /5740/);

  // One started to take it (a smoke stack) takes it at once, and the holder steps back.
  const stack = await openToolChannel(hub, { port: 5742, take: true, ...quiet });
  assert.match(readFileSync(file, "utf8"), /5742/);
  await assert.rejects(first.identify("ada"), /Inactive channel/);
  await first.check();
  assert.equal(first.holding(), false);
  await first.close();
  assert.match(
    readFileSync(file, "utf8"),
    /5742/,
    "a server that does not hold the file leaves it",
  );

  // The holder removes the file when it stops, and a waiting server takes it on its next read.
  await stack.close();
  assert.equal(existsSync(file), false);
  await waiting.check();
  assert.equal(waiting.holding(), true);
  assert.match(readFileSync(file, "utf8"), /5741/);
  assert.equal(statSync(file).mode & 0o777, 0o600);

  const previous = waiting.token;
  // A holder whose process is gone, or whose file nobody marked for a while, is replaced.
  const { pid: gone } = spawnSync(process.execPath, ["-e", ""]);
  writeFileSync(file, JSON.stringify({ url: "http://127.0.0.1:5750", token: "gone", pid: gone }));
  await waiting.check();
  assert.equal(waiting.holding(), true);
  assert.notEqual(waiting.token, previous);
  const old = await toolCall(
    waiting,
    "find_novogent_action",
    { profile: "ada", args: {} },
    { token: previous },
  );
  assert.equal(old.status, 401);
  assert.match(readFileSync(file, "utf8"), /5741/);
  writeFileSync(
    file,
    JSON.stringify({ url: "http://127.0.0.1:5751", token: "old", pid: process.pid }),
  );
  const long = new Date(Date.now() - 120_000);
  utimesSync(file, long, long);
  await waiting.check();
  assert.match(readFileSync(file, "utf8"), /5741/);

  // A running holder that marks its file keeps it.
  writeFileSync(
    file,
    JSON.stringify({ url: "http://127.0.0.1:5752", token: "live", pid: process.pid }),
  );
  await waiting.check();
  assert.equal(waiting.holding(), false);
  await waiting.close();
  assert.match(readFileSync(file, "utf8"), /5752/);
});

/** Ada's run of the card `id`, given by somebody who may give Ada work, as the plugin names it. */
async function cardRun(hub: HermesHub, id: string) {
  hub.api.request = async (method, path, request) => {
    assert.equal(method, "GET");
    assert.equal(path, `/api/plugins/kanban/tasks/${id}`);
    return request.schema.parse({
      task: { id, title: "Night", status: "running", assignee: "ada" },
      comments: [],
      events: [
        { id: 1, kind: "assigned", payload: { assignee: "ada" }, created_at: 1_800_000_001 },
      ],
      links: { parents: [], children: [] },
      link_tasks: [],
    });
  };
  await testPerson(store.db, "giver", { on: [botIdOf(hub, "ada")] });
  await recordAuthority(store.db, { kind: "card", cardId: id }, "giver");
  return { kind: "card", id };
}

test("report_metric and assign_work answer through the channel, and a refusal says what to fix", async () => {
  const { hub } = await fakeHermes();
  const channel = await openToolChannel(hub, { port: 5743 });
  const run = await cardRun(hub, "t_count");
  const refusalOf = async (response: Response) =>
    z.object({ ok: z.literal(false), error: z.string() }).parse(await response.json());

  const metric = await toolCall(
    channel,
    "report_metric",
    {
      profile: "ada",
      run,
      args: { goal: "goal-ffffff", value: 3, source_file: "finance/revenue.md" },
    },
    { hub },
  );
  assert.equal(metric.status, 422);
  assert.match(
    (await refusalOf(metric)).error,
    /No goal `goal-ffffff`\. The company has set no goals yet\./,
  );

  const shape = await toolCall(channel, "report_metric", {
    profile: "ada",
    args: { goal: "goal-ffffff", value: "3", source_file: "/etc/passwd" },
  });
  assert.equal(shape.status, 422);
  const words = (await refusalOf(shape)).error;
  assert.match(words, /(^|; )value: /);
  assert.match(words, /(^|; )source_file: /);
  for (const outside of ["../secrets.md", "finance\\revenue.md", "finance/\u0007.md", "a//b.md"]) {
    const refused = await toolCall(channel, "report_metric", {
      profile: "ada",
      args: { goal: "goal-ffffff", value: 3, source_file: outside },
    });
    assert.equal(refused.status, 422, outside);
    assert.match((await refusalOf(refused)).error, /(^|; )source_file: /, outside);
  }

  const work = await toolCall(channel, "assign_work", {
    profile: "ada",
    args: { assignee: botIdOf(hub, "bora"), title: "Write the pages", body: "Ten of them." },
  });
  assert.equal(work.status, 422);
  assert.match((await refusalOf(work)).error, /Nobody's request stands behind this turn/);
  await channel.close();
});

test("hold_send answers through the channel with the draft's words and mark, and a call without its fingerprint is refused", async () => {
  const { hub } = await fakeHermes();
  const channel = await openToolChannel(hub, { port: 5744 });
  const send = {
    tool: "a2a_call",
    args: { agent: "acme-sales", message: "Our quote is $1,200." },
    digest: "a".repeat(64),
  };
  // The plugin reads this envelope (hermes-plugin/sends.py): the desk's answer under `result`.
  const heldAnswer = z.object({
    ok: z.literal(true),
    result: z.object({ held: z.literal(true), id: z.string(), message: z.string() }),
  });
  // The default policy lets out a send somebody here asked for, and only that.
  const { owner } = await people();
  const run = await cardRun(hub, "t_mail");
  const open = await toolCall(channel, "hold_send", { profile: "ada", run, args: send }, { hub });
  assert.match(await open.text(), /"release":true/);
  // A Bot that works guided leaves the same send to a person.
  const ada = { botId: botIdOf(hub, "ada"), team: null };
  await setAutonomy(store.db, { kind: "person", id: owner.user.id }, ada, "guided");
  const guided = { ...send, digest: "d".repeat(64) };
  const waits = await toolCall(
    channel,
    "hold_send",
    { profile: "ada", run, args: guided },
    { hub },
  );
  heldAnswer.parse(await waits.json());
  await setAutonomy(store.db, { kind: "person", id: owner.user.id }, ada, null);
  await recordAuthority(
    store.db,
    { kind: "card", cardId: "t_mail" },
    { userId: "giver", outside: true },
  );
  const mail = { ...send, digest: "b".repeat(64) };
  const outside = await toolCall(
    channel,
    "hold_send",
    { profile: "ada", run, args: mail },
    { hub },
  );
  heldAnswer.parse(await outside.json());
  const nobody = { ...send, digest: "c".repeat(64) };
  const unasked = await toolCall(channel, "hold_send", { profile: "ada", args: nobody });
  heldAnswer.parse(await unasked.json());

  await changePolicy(
    store.db,
    { kind: "person", id: owner.user.id },
    withPolicy({ holdSends: true }),
    null,
  );
  const first = await toolCall(channel, "hold_send", { profile: "ada", args: send });
  assert.equal(first.status, 200);
  const held = heldAnswer.parse(await first.json()).result;
  assert.ok(held.message.includes(`[Novogent draft ${held.id}]`), held.message);
  const again = await toolCall(channel, "hold_send", { profile: "ada", args: send });
  assert.equal(
    heldAnswer.parse(await again.json()).result.id,
    held.id,
    "the same call is one draft",
  );

  const unsigned = await toolCall(channel, "hold_send", {
    profile: "ada",
    args: { ...send, digest: "short" },
  });
  assert.equal(unsigned.status, 422);
  assert.match(
    z.object({ ok: z.literal(false), error: z.string() }).parse(await unsigned.json()).error,
    /(^|; )digest: /,
  );
  await channel.close();
});

test("publish_report answers through the channel and the report is listed; a report without words is refused", async () => {
  const { hub } = await fakeHermes();
  const channel = await openToolChannel(hub, { port: 5745 });
  const run = await cardRun(hub, "t_night");
  const published = await toolCall(
    channel,
    "publish_report",
    {
      profile: "ada",
      run,
      args: {
        title: "Night of 2 December",
        body: "- One lesson",
        kind: "nightly_review",
        card_id: "t_night",
      },
    },
    { hub },
  );
  assert.equal(published.status, 200);
  const { result } = z
    .object({
      ok: z.literal(true),
      result: z.object({ published: z.literal(true), id: z.string(), message: z.string() }),
    })
    .parse(await published.json());
  const listed = await reportDesk(store.db).list(5);
  assert.deepEqual(
    listed.map((each) => [each.id, each.kind, each.botId, each.title]),
    [[result.id, "nightly_review", botIdOf(hub, "ada"), "Night of 2 December"]],
  );
  assert.equal((await reportDesk(store.db).read(result.id))?.cardId, "t_night");

  const empty = await toolCall(channel, "publish_report", {
    profile: "ada",
    args: { title: "Nothing", body: "  " },
  });
  assert.equal(empty.status, 422);
  assert.match(
    z.object({ ok: z.literal(false), error: z.string() }).parse(await empty.json()).error,
    /(^|; )body: /,
  );
  await channel.close();
});

test("a slow prompt refresh keeps the Bot channel live and answering while another server waits", async () => {
  const { hub, home } = await fakeHermes();
  const file = join(home, "novogent", "server.json");
  const waiting = await openToolChannel(hub, { port: 5755, checkMs: 60_000 });
  const publishing = Promise.withResolvers<void>();
  const finish = Promise.withResolvers<void>();
  const opening = openToolChannel(hub, {
    port: 5756,
    take: true,
    checkMs: 10,
    onHold: () => {
      publishing.resolve();
      return finish.promise;
    },
  });
  try {
    await publishing.promise;
    // Simulate more than a full lease passing before all the profiles are ready.
    const old = new Date(Date.now() - 120_000);
    utimesSync(file, old, old);
    for (let i = 0; i < 200 && statSync(file).mtimeMs < old.getTime() + 1000; i++)
      await new Promise((resolve) => setTimeout(resolve, 5));
    await waiting.check();
    assert.equal(waiting.holding(), false);
    // A refused caller gets 401; this call is let in, and only its empty report is refused.
    const args = { title: "Nothing", body: "  " };
    const reached = await toolCall(await opening, "publish_report", { profile: "ada", args });
    assert.equal(reached.status, 422);
  } finally {
    finish.resolve();
    await (await opening).close();
    await waiting.close();
  }
});

test("only the server holding the channel writes the prompt files, and one taking it back writes its own", async () => {
  const { hub: devHub, home } = await fakeHermes();
  const stackHub = new HermesHub({ install: { bin, agentDir: dir, home } });
  await bindTestProfiles(store.db, stackHub, ["default", "ada", "bora"]);
  hubs.push(stackHub);
  const file = join(home, "novogent", "operating-policy.md");
  const quiet = { checkMs: 60_000 };
  let devPolicy = "# Development server's policy";
  const dev = await openToolChannel(devHub, {
    port: 5753,
    ...quiet,
    onHold: () => writePromptFile(devHub, "operating-policy.md", devPolicy),
  });
  await dev.check();
  assert.equal(readFileSync(file, "utf8"), devPolicy);

  const stack = await openToolChannel(stackHub, {
    port: 5754,
    take: true,
    ...quiet,
    onHold: () => writePromptFile(stackHub, "operating-policy.md", "# Test stack's policy"),
  });
  await stack.check();
  assert.equal(readFileSync(file, "utf8"), "# Test stack's policy");
  await dev.check();

  // A policy changed on the waiting server stays in its records until it holds the channel again.
  devPolicy = "# Development server's new policy";
  await writePromptFile(devHub, "operating-policy.md", devPolicy);
  assert.equal(readFileSync(file, "utf8"), "# Test stack's policy");

  await stack.close();
  await dev.check();
  assert.equal(readFileSync(file, "utf8"), devPolicy);

  // Bots read the policy while no server runs, so a stopping server leaves it.
  await dev.close();
  assert.equal(readFileSync(file, "utf8"), devPolicy);
});

test("the advice setting changes what Bots volunteer without changing how they carry out work", async () => {
  const { owner } = await people();
  const { hub, home } = await fakeHermes();
  const byDefault = renderConduct(DEFAULT_POLICY);
  assert.match(byDefault, /say so once, in one sentence, before you start/);
  for (const advice of ["asked", "always", "matters"] as const) {
    const next = withPolicy({ advice });
    await call(companyRouter.setPolicy, await revisionFor(next), { context: context(owner, hub) });
    const conduct = readFileSync(join(home, "novogent", "conduct.md"), "utf8");
    const policy = readFileSync(join(home, "novogent", "operating-policy.md"), "utf8");
    assert.ok(conduct.length <= CONDUCT_MAX_CHARS);
    assert.match(conduct, /Always name errors. Confirm sound work when asked/);
    assert.match(conduct, /check that what it relies on is there/);
    assert.match(conduct, /A request is the yes to all it takes, new Bots included/);
    assert.match(conduct, /Only a company's first plan is shown for one yes/);
    assert.match(conduct, /Only when 5 or 6 is your own idea, ask once/);
    assert.match(conduct, /What is free and can be undone, do and tell/);
    assert.match(conduct, /choose the best permitted method, act and verify/);
    assert.equal(policy, renderPolicy(DEFAULT_POLICY));
    assert.doesNotMatch(policy, /Always name errors/);
    if (advice === "asked") {
      assert.match(conduct, /add no tip, note or other way to do it unless they ask/);
      assert.doesNotMatch(conduct, /say so once/);
    } else if (advice === "always") {
      assert.match(conduct, /Whenever you see a better way/);
    } else assert.equal(conduct, byDefault);
  }
});

test("a change to a Bot's instructions is in the log, and only the Bot's latest one gives its earlier text back", async () => {
  const { owner } = await people();
  const { hub } = await fakeHermes();
  const ada = botIdOf(hub, "ada");
  const bora = botIdOf(hub, "bora");
  const actor = { kind: "bot", id: ada } as const;
  const style = { tone: "warm", length: null, rules: "" } as const;
  const changed = (before: string, after: string) =>
    recordInstructions(store.db, actor, bora, {
      before: { soul: before, answerStyle: style },
      after: { soul: after },
    });
  await changed("First.\n", "Second.\n");
  await changed("Second.\n", "Second.\n");

  const first = await call(companyRouter.audit, {}, { context: context(owner) });
  assert.equal(first.entries.length, 1, "an unchanged text records nothing");
  const [entry] = first.entries;
  assert.ok(entry?.subject === "instructions");
  assert.equal(entry.botId, bora);
  assert.deepEqual(entry.parts, ["soul"], "what the change left alone is not part of it");
  assert.deepEqual(entry.actor, { kind: "bot", id: ada, name: ada });
  assert.equal(entry.undoable, true);
  assert.deepEqual(await replacedInstructions(store.db, entry.id), {
    botId: bora,
    told: { soul: "First.\n" },
  });

  await recordInstructions(store.db, actor, bora, {
    before: { soul: "Second.\n", answerStyle: style },
    after: { soul: "Second.\n", answerStyle: { ...style, length: "short" } },
  });
  const next = await call(companyRouter.audit, {}, { context: context(owner) });
  const answered = next.entries.find((each) => each.id !== entry.id);
  assert.ok(answered?.subject === "instructions");
  assert.deepEqual(answered.parts, ["answerStyle"]);
  assert.deepEqual(await replacedInstructions(store.db, answered.id), {
    botId: bora,
    told: { answerStyle: style },
  });

  const starters = [{ label: "Plan", message: "Plan my week." }];
  await recordInstructions(store.db, actor, bora, {
    before: { starters: null },
    after: { starters },
  });
  const last = await call(companyRouter.audit, {}, { context: context(owner) });
  const started = last.entries.find((each) => ![entry.id, answered.id].includes(each.id));
  assert.ok(started?.subject === "instructions");
  assert.deepEqual(started.parts, ["starters"]);
  assert.deepEqual(
    await replacedInstructions(store.db, started.id),
    { botId: bora, told: { starters: null } },
    "undoing it goes back to those of its template",
  );
  await assert.rejects(replacedInstructions(store.db, entry.id), NotUndoable);
  await assert.rejects(
    call(companyRouter.undo, { id: entry.id }, { context: context(owner) }),
    refusedWith("NOT_UNDOABLE"),
  );
});
