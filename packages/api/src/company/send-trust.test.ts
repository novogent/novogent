import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { decision } from "@novogent/db/schema/company";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";

import { accessFor } from "../access/access";
import { testPerson } from "../access/access.fixtures";
import { FROM_NOW_ON } from "../schemas/company";
import { TRUST_LEFT_DAYS } from "../schemas/send-trust";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { changePolicy, DEFAULT_POLICY } from "./policy";
import { leaveSendTrust, readSendTrust } from "./send-trust";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 20, 12);
const WAY = "mcp__mail__send_email";

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
  await testPerson(store.db, "boss", { owner: true });
  const policy = { ...DEFAULT_POLICY, holdSends: true };
  await changePolicy(store.db, { kind: "person", id: "boss" }, policy, null);
});
afterEach(async () => {
  await hub.close();
  store.close();
});

/** A draft of ada's that `boss` decided `daysAgo`, or one that still waits without a `choice`. */
async function draft(
  daysAgo: number,
  choice: string | null,
  { note = null, covered = true }: { note?: string | null; covered?: boolean } = {},
): Promise<void> {
  const at = new Date(NOW - daysAgo * DAY);
  await store.db.insert(decision).values({
    id: crypto.randomUUID(),
    kind: "draft",
    actorKind: "bot",
    actorId: ada,
    botId: ada,
    title: "a@example.com",
    choice,
    note,
    createdAt: at,
    data: { tool: WAY, args: {}, ways: [WAY], covered },
    ...(choice
      ? { status: "settled", settledByKind: "person", settledBy: "boss", settledAt: at }
      : { status: "pending" }),
  });
}

const read = async (now = NOW) =>
  readSendTrust(store.db, await accessFor({ db: store.db }, "boss"), now);

test("twenty drafts sent as written raise one suggestion, and a no keeps it away for its time", async () => {
  for (let at = 0; at < 18; at += 1) await draft(1 + at, "send");
  await draft(3, "cancel", { note: "Say Monday." });
  await draft(2, null);
  assert.deepEqual((await read()).suggestions, [], "nineteen are too few");
  assert.deepEqual((await read()).counts, [
    { botId: ada, way: WAY, unchanged: 18, changed: 1, cancelled: 0, waiting: 1 },
  ]);

  await draft(1, "send");
  const { suggestions } = await read();
  assert.deepEqual(suggestions, [{ kind: "allow", botId: ada, way: WAY, unchanged: 19, of: 20 }]);
  await leaveSendTrust(store.db, { botId: ada, way: WAY }, NOW);
  assert.deepEqual((await read()).suggestions, []);
  // Newer drafts keep the evidence fresh, so it comes back once the time is over.
  const later = NOW + (TRUST_LEFT_DAYS + 1) * DAY;
  assert.equal((await read(later)).suggestions.length, 1);
});

test("drafts of a few days, drafts a permission would not cover and a policy that holds nothing raise none", async () => {
  for (let at = 0; at < 20; at += 1) await draft(at % 5, "send");
  assert.deepEqual((await read()).suggestions, []);
  for (let at = 0; at < 20; at += 1) await draft(20, "send", { covered: false });
  assert.deepEqual((await read()).suggestions, []);
  await draft(20, "send");
  assert.equal((await read()).suggestions.length, 1);
  await store.db.delete(decision);
  for (let at = 0; at < 20; at += 1) await draft(20 - at, "cancel");
  assert.deepEqual((await read()).suggestions, []);
});

test("a way that goes out alone is suggested back when the drafts that still wait go wrong", async () => {
  await draft(30, FROM_NOW_ON);
  for (let at = 0; at < 10; at += 1)
    await draft(1 + at, at < 7 ? "send" : "cancel", { covered: false });
  assert.deepEqual((await read()).suggestions, [
    { kind: "hold", botId: ada, way: WAY, unchanged: 7, of: 10 },
  ]);
});
