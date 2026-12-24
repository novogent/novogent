import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { user } from "@novogent/db/schema/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { recordInstructions } from "../company/instructions";
import type { Context } from "../context";
import { appRouter } from "../routers/index";
import { testConversation, testGrant, testPerson } from "./access.fixtures";

// Managing a Bot is apart from talking with it (ADR-029): a manager changes its settings and opens
// no conversation, whoever writes to it changes no setting, and neither widens anyone's rights.

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
let owner: Session;
let manager: Session;
let member: Session;
/** What reached Hermes: a refusal leaves it empty. */
let reached: string[];

beforeEach(async () => {
  store = createTestDatabase();
  reached = [];
  hub = new HermesHub({ install: { home: "/unused", agentDir: "unused", bin: "unused" } });
  Object.assign(hub.api, {
    request: async (method: string, path: string) => {
      reached.push(`${method} ${path}`);
      throw new Error("Hermes was asked");
    },
  });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
  owner = await testPerson(store.db, "owner", { owner: true });
  manager = await testPerson(store.db, "manager");
  member = await testPerson(store.db, "member");
  await testGrant(store.db, "manager", ada, "manage");
  await testGrant(store.db, "member", ada, "message");
  reached = [];
});
afterEach(() => {
  hub.close();
  store.close();
});

const as = (session: Session): { context: Context } => ({
  context: { session, db: store.db, trustedOrigins: [], hermes: async () => hub },
});

const code = async (run: Promise<unknown>) => {
  try {
    await run;
    return "allowed";
  } catch (error) {
    return error instanceof ORPCError ? String(error.code) : "allowed";
  }
};

test("only a manager's save reaches the Bot, and it stops with the right", async () => {
  const save = (session: Session) =>
    code(call(appRouter.botAdmin.setInstructions, { botId: ada, soul: "Be brief." }, as(session)));
  assert.equal(await save(member), "FORBIDDEN");
  assert.deepEqual(reached, []);
  await save(manager);
  assert.notDeepEqual(reached, []);
  reached = [];
  await testGrant(store.db, "manager", ada, "message");
  assert.equal(await save(manager), "FORBIDDEN");
  assert.deepEqual(reached, []);
});

test("a manager opens no conversation, stops no turn, reaches no server password manager or memory of the Bot", async () => {
  const at = { botId: ada };
  const refused = [
    call(appRouter.bots.history, { ...at, limit: 10 }, as(manager)),
    call(appRouter.bots.stop, at, as(manager)),
    call(appRouter.topics.list, at, as(manager)),
    call(appRouter.passwords.lock, { ...at, source: "vault" }, as(manager)),
    call(appRouter.memory.list, at, as(manager)),
    call(appRouter.connections.connect, { ...at, connection: "notion" } as never, as(manager)),
  ];
  assert.deepEqual(
    await Promise.all(refused.map(code)),
    refused.map(() => "FORBIDDEN"),
  );
  // An owner has every right on the Bot, and none of them opens somebody else's conversation.
  await testConversation(store.db, "member", ada, "member-topic");
  const topic = { ...at, topic: "member-topic", limit: 10 };
  assert.equal(await code(call(appRouter.bots.history, topic, as(owner))), "NOT_FOUND");
  assert.deepEqual(reached, []);
});

test("a manager cannot give rights, copy, export, import or undo their way to more", async () => {
  const rights = { message: true, share: true, assign: true, manage: true };
  const none = { message: false, share: false, assign: false, manage: true };
  const actor = { kind: "person", id: "manager" } as const;
  await recordInstructions(store.db, actor, ada, {
    before: { soul: "First" },
    after: { soul: "Second" },
  });
  await recordInstructions(store.db, actor, ada, {
    before: { soul: "Second" },
    after: { soul: "Third" },
  });
  const { entries } = await call(appRouter.company.audit, {}, as(owner));
  const [latest, stale] = entries.filter((entry) => entry.subject === "instructions");
  assert.ok(latest && stale);
  const refused = [
    call(
      appRouter.botAccess.set,
      { userId: "manager", botId: ada, rights, expected: none } as never,
      as(manager),
    ),
    call(appRouter.botAdmin.duplicate, { botId: ada } as never, as(manager)),
    call(appRouter.botAdmin.export, { botId: ada }, as(manager)),
    call(appRouter.botAdmin.import, {} as never, as(manager)),
    call(appRouter.company.undo, { id: latest.id }, as(manager)),
  ];
  assert.deepEqual(
    await Promise.all(refused.map(code)),
    refused.map(() => "FORBIDDEN"),
  );
  assert.equal(
    await code(call(appRouter.company.undo, { id: stale.id }, as(owner))),
    "NOT_UNDOABLE",
  );
  assert.deepEqual(reached, []);
});

test("a changed owner role holds from the next call and opens no conversation", async () => {
  const at = { botId: ada };
  const passwords = (session: Session) => code(call(appRouter.passwords.overview, at, as(session)));
  await store.db.update(user).set({ superadmin: true }).where(eq(user.id, "manager"));
  await store.db.update(user).set({ superadmin: null }).where(eq(user.id, "owner"));
  assert.notEqual(await passwords(manager), "FORBIDDEN");
  assert.notEqual(await passwords(owner), "allowed");
  await testConversation(store.db, "member", ada, "member-topic");
  const topic = { ...at, topic: "member-topic", limit: 10 };
  assert.equal(await code(call(appRouter.bots.history, topic, as(manager))), "NOT_FOUND");
});

test("whoever writes to the Bot runs its skills and no command that changes it", async () => {
  await testGrant(store.db, "owner", ada, "message");
  const ran: string[] = [];
  const bot = hub.bot("ada");
  bot.personChat = async (title) => title.slice(-16);
  bot.commands = async () => ({
    pairs: [
      ["/tools", "Manage tools"],
      ["/tone", "House tone"],
    ],
    commands: { "/tools": {}, "/approvals": {} },
  });
  bot.dispatchCommand = async (name) => {
    ran.push(name);
    return { type: "exec", output: "done" };
  };
  const run = (session: Session, name: string) =>
    code(call(appRouter.bots.command, { botId: ada, name }, as(session)));
  assert.equal(await run(member, "tools"), "FORBIDDEN");
  assert.equal(await run(member, "nothing"), "FORBIDDEN");
  assert.equal(await run(member, "tone"), "allowed");
  assert.equal(await run(member, "status"), "allowed");
  assert.equal(await run(owner, "tools"), "allowed");
  assert.deepEqual(ran, ["tone", "status", "tools"]);
  const offered = await call(appRouter.bots.commands, { botId: ada }, as(member));
  assert.deepEqual(
    offered.map((command) => command.name),
    ["tone"],
  );
  // Hermes runs a command it receives as a message, so the same command does not go as one.
  const said = call(appRouter.bots.send, { botId: ada, text: "/approvals off" }, as(member));
  assert.equal(await code(said), "FORBIDDEN");
});
