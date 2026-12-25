import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import type { Session } from "@novogent/auth";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";

import { runAction } from "../bot-calls";
import { ToolRefusal } from "../company/desk";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { Context, ServerContext } from "../context";
import { appRouter } from "../routers";
import { testPerson } from "./access.fixtures";
import { ownDeviceRefusal } from "./own-device";

// What an owner does on their own device: a Bot in the owner's own turn is refused with the page
// that has it, before Hermes or the installation is asked, and the owner's own session passes.

let store: TestDatabase;
let hub: HermesHub;
let botId: string;
let owner: Session;
let reached = 0;

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  botId = botIdOf(hub, "ada");
  owner = await testPerson(store.db, "owner", { owner: true, on: [botId] });
  reached = 0;
});
afterEach(() => {
  hub.close();
  store.close();
});

const server = (): ServerContext => ({
  db: store.db,
  trustedOrigins: [],
  hermes: () => {
    reached += 1;
    return Promise.reject(new Error("no Hermes in this test"));
  },
});
const asOwner = (): { context: Context } => ({ context: { ...server(), session: owner } });

const address = { name: "calendar", url: "https://mcp.example.test/mcp", signIn: "none" };
const modelServer = { home: "primary", baseUrl: "https://models.example.test/v1", model: "m" };
const request = { platform: "telegram", requestId: "0123456789abcdef" };
const write = { kind: "memory", id: "01234567", apply: true };

/** Each action with an input that is valid, and the page its refusal names. */
const refusals = (): [action: string, input: Record<string, unknown>, page: string][] => [
  ["invitations.create", {}, "/people"],
  ["remoteAccess.change", { kind: "lan" }, "/settings/remote-access"],
  ["accounts.saveServer", modelServer, "/settings/models"],
  ["connections.addByAddress", { botId, ...address }, `/bots/${botId}/connections`],
  ["connections.connectApp", { botId, app: "gmail" }, `/bots/${botId}/connections`],
  ["connections.respond", { botId, operationId: "op", answer: approve }, `/bots/${botId}`],
  ["messaging.allow", { botId, ...request }, `/bots/${botId}/messaging`],
  ["memory.answerWrite", { botId, ...write }, `/bots/${botId}/memory`],
  ["memory.setLearning", { botId, change: { askSkills: false } }, `/bots/${botId}/memory`],
];
const approve = { targets: [{ name: "calendar", approved: true }], finish: false };

test("a Bot in an owner's turn is refused with the page where the owner does it", async () => {
  for (const [action, input, page] of refusals()) {
    await assert.rejects(
      runAction(server(), { profile: botId, person: owner.user }, { action, input }),
      (error: unknown) =>
        error instanceof ToolRefusal &&
        error.message.startsWith(`${action}: NEEDS_OWN_DEVICE:`) &&
        error.message.includes(`open ${page} in Novogent`),
      action,
    );
  }
  assert.equal(reached, 0, "refused before Hermes is asked");
  assert.deepEqual(await call(appRouter.invitations.list, undefined, asOwner()), []);
});

test("the owner's own session passes, and a Bot still turns a gate on", async () => {
  assert.ok((await call(appRouter.invitations.create, {}, asOwner())).token);
  const passes: Promise<unknown>[] = [
    call(appRouter.accounts.saveServer, modelServer, asOwner()),
    call(appRouter.connections.addByAddress, { botId, ...address, signIn: "none" }, asOwner()),
    call(appRouter.connections.connectApp, { botId, app: "gmail" }, asOwner()),
    call(appRouter.connections.respond, { botId, operationId: "op", answer: approve }, asOwner()),
    call(appRouter.messaging.allow, { botId, ...request }, asOwner()),
    call(appRouter.memory.answerWrite, { botId, ...write, kind: "memory" }, asOwner()),
    call(appRouter.memory.setLearning, { botId, change: { askSkills: false } }, asOwner()),
    call(
      appRouter.memory.setLearning,
      { botId, change: { askSkills: true } },
      { context: { ...server(), session: null, bot: { profile: botId, person: owner.user } } },
    ),
  ];
  for (const outcome of await Promise.allSettled(passes)) {
    assert.equal(outcome.status, "rejected");
    const { reason } = outcome as PromiseRejectedResult;
    assert.notEqual(reason instanceof ORPCError && reason.code, "NEEDS_OWN_DEVICE");
  }
  assert.equal(reached, passes.length, "each reached Hermes, which this test has not");
});

test("a call an owner makes on their own device is known before anybody is asked to allow it", () => {
  const { accounts, connections, invitations, memory, messaging, remoteAccess } = appRouter;
  const guarded = [
    invitations.create,
    remoteAccess.change,
    accounts.saveServer,
    connections.addByAddress,
    connections.connectApp,
    connections.respond,
    messaging.allow,
    memory.answerWrite,
    memory.setLearning,
  ];
  for (const [at, [action, input, page]] of refusals().entries()) {
    const procedure = guarded[at];
    assert.ok(procedure);
    assert.ok(ownDeviceRefusal(procedure, input)?.message.includes(`open ${page} in`), action);
  }
  assert.equal(ownDeviceRefusal(memory.setLearning, { botId, change: { askSkills: true } }), null);
  assert.equal(ownDeviceRefusal(connections.connect, { botId, connection: "notion" }), null);
});
