import assert from "node:assert/strict";
import { beforeEach, afterEach, test } from "node:test";

import { goal } from "@novogent/db/schema/goals";
import { userAppearance } from "@novogent/db/schema/appearance";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { writeLinkIn } from "@novogent/auth/bot-access";

import { testConversation, testGrant, testPerson } from "../access/access.fixtures";
import { recordAuthority } from "../access/authority";
import { UNASKED_READS } from "../access/unasked";
import { actionsOf } from "../bot-calls";
import { appRouter } from "../routers";
import type { Run } from "./callbacks";
import { executePlugin } from "./channel";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { runStands } from "./origin";

// Whose rights a Bot's tool call takes, through the entry both of the plugin's transports use.
// Hermes is one line here: which person's message runs in a session now.

let store: TestDatabase;
let hub: HermesHub;
let ada: string;
let bora: string;
let reached: number;
/** The submission Hermes says runs in each session. */
let running: Map<string, string>;

beforeEach(async () => {
  store = createTestDatabase();
  hub = new HermesHub({ install: { home: "unused", bin: "unused", agentDir: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  running = new Map();
  reached = 0;
  await testPerson(store.db, "olga", { owner: true, on: [ada, bora] });
  await testPerson(store.db, "mert", { on: [ada] });
});
afterEach(async () => {
  await hub.close();
  store.close();
});

const server = () => ({
  db: store.db,
  hermes: () => {
    reached += 1;
    return Promise.reject(new Error("Hermes is not part of this test"));
  },
  trustedOrigins: [],
});

interface At {
  session?: string;
  turn?: string;
  run?: Run;
}
const proofOf = (at: At) => async () => (at.session ? (running.get(at.session) ?? null) : null);

/** What the plugin's gate does before the tool starts, while the turn is known to run. */
const tool = (name: string, args: Record<string, unknown>, at: At) =>
  executePlugin(
    {
      server: server(),
      markdown: () => assert.fail("Unexpected reply"),
      viewNamed: () => assert.fail("Unexpected view"),
    },
    ada,
    {
      signal: AbortSignal.timeout(10_000),
      proof: proofOf(at),
      files: () => assert.fail("No files"),
    },
    { route: { kind: "tool", name }, args, ...at },
  );
const begin = async (session: string, turn: string) => {
  const answer = await tool("check_authority", { revision: null, acts: true }, { session, turn });
  assert.deepEqual(answer, { ok: true, body: { result: { allowed: true } } });
};
const run = (action: string, input: unknown, at: At) =>
  tool("run_novogent_action", { action, input }, at);

const goals = async () => (await store.db.select().from(goal)).length;
const GOAL = { title: "Open 3 shops", target: 3, unit: "shops", sourceFile: null };
const errorOf = (answer: Awaited<ReturnType<typeof tool>>) => (answer.ok ? "" : answer.error);

test("two people's turns on one Bot at once each keep their own rights", async () => {
  running.set("s-olga", "person:olga/1").set("s-mert", "person:mert/1");
  await Promise.all([begin("s-olga", "t1"), begin("s-mert", "t2")]);
  const olga = { session: "s-olga", turn: "t1" };
  const mert = { session: "s-mert", turn: "t2" };
  const [hers, his, theirs] = await Promise.all([
    run("settings.setAppearance", { theme: "dark" }, olga),
    run("company.setAppearance", { hue: 40, colour: null }, mert),
    run("settings.setAppearance", { theme: "light" }, mert),
  ]);
  assert.ok(hers.ok && theirs.ok);
  assert.match(errorOf(his), /mert is not an owner/);
  const themes = await store.db.select().from(userAppearance);
  assert.deepEqual(themes.map(({ userId, theme }) => [userId, theme]).sort(), [
    ["mert", "light"],
    ["olga", "dark"],
  ]);
});

test("a late call, one from no known turn and one naming another turn write nothing", async () => {
  running.set("s1", "person:olga/1");
  await begin("s1", "t1");
  // The owner's turn ended with its call still on the way, and a member's runs in the same chat.
  running.set("s1", "person:mert/2");
  await begin("s1", "t2");
  for (const at of [
    { session: "s1", turn: "t1" },
    { session: "s1", turn: "t9" },
    { session: "s1" },
  ])
    assert.match(errorOf(await run("goals.save", GOAL, at)), /Nobody's request stands behind/);
  const work = { assignee: bora, title: "Write", body: "The pages." };
  assert.match(errorOf(await tool("assign_work", work, { session: "s1", turn: "t1" })), /Nobody's/);
  // The member may use Ada alone, so their turn hands Bora nothing either.
  assert.match(
    errorOf(await tool("assign_work", work, { session: "s1", turn: "t2" })),
    /may not give work to that Bot/,
  );
  assert.equal(await goals(), 0);
  assert.equal(reached, 0, "no refused call asked Hermes for anything");
  assert.ok((await run("goals.state", undefined, { session: "s1" })).ok, "reading stays open");
});

test("search names no action the person may not run as one that runs", async () => {
  running.set("s1", "person:mert/1");
  await begin("s1", "t1");
  const at = { session: "s1", turn: "t1" };
  const found = async (words: string) =>
    z
      .object({
        result: z.object({
          actions: z.array(
            z.object({
              name: z.string(),
              input: z.unknown().optional(),
              unavailable: z.string().optional(),
            }),
          ),
        }),
      })
      .parse(((await tool("find_novogent_action", { words }, at)) as { body: unknown }).body).result
      .actions;
  const backups = (await found("backup schedule")).find(
    ({ name }) => name === "backups.setSchedule",
  );
  assert.match(backups?.unavailable ?? "", /Only an owner/);
  assert.equal(backups?.input, undefined);
  const routine = (await found("add a routine")).find(({ name }) => name === "routines.create");
  assert.ok(routine?.input);
  await testGrant(store.db, "mert", ada, "message");
  const barred = (await found("add a routine")).find(({ name }) => name === "routines.create");
  assert.ok(barred?.unavailable, "a right taken away leaves the search at once");
});

test("a routine acts for the person on record until they may no longer give its Bot work", async () => {
  const routine: Run = { kind: "routine", id: "abc123" };
  const at = { session: "cron_abc123_20261222_090000", turn: "t1", run: routine };
  assert.match(errorOf(await run("goals.save", GOAL, at)), /Nobody's/, "nobody on record");

  await recordAuthority(store.db, { kind: "routine", botId: ada, routineId: "abc123" }, "olga");
  assert.ok((await run("goals.save", GOAL, at)).ok);
  assert.equal(await goals(), 1);
  // The person is not in the turn: neither what an owner changes nor what is their own.
  assert.ok(!(await run("company.setAppearance", { hue: 40, colour: null }, at)).ok);
  assert.ok(!(await run("settings.setAppearance", { theme: "dark" }, at)).ok);

  await recordAuthority(store.db, { kind: "routine", botId: ada, routineId: "abc123" }, "mert");
  assert.equal(await runStands(server(), ada, routine), true);
  await testGrant(store.db, "mert", ada, "message");
  assert.equal(await runStands(server(), ada, routine), false);
  assert.ok(!(await run("goals.save", { ...GOAL, title: "Open 4 shops" }, at)).ok);
  assert.equal(await goals(), 1);
});

test("Hermes's own routine and card tools ask for the same rights and keep the first person", async () => {
  running.set("s1", "person:mert/1");
  await begin("s1", "t1");
  const at = { session: "s1", turn: "t1" };
  const routine: Run = { kind: "routine", id: "abc123" };
  assert.ok((await tool("note_work", { op: "may_schedule" }, at)).ok);
  assert.ok((await tool("note_work", { op: "may_hand", assignee: "ada" }, at)).ok);
  assert.ok(!(await tool("note_work", { op: "may_hand", assignee: "bora" }, at)).ok);
  await testConversation(store.db, "mert", ada);
  assert.ok((await tool("note_work", { op: "scheduled", id: "abc123" }, at)).ok);

  // Another person's turn cannot take the routine by naming it as made; changing it does.
  running.set("s2", "person:olga/1");
  await begin("s2", "t2");
  const named = tool("note_work", { op: "scheduled", id: "abc123" }, { session: "s2", turn: "t2" });
  await assert.rejects(named, "its result may be going into mert's chat, and Hermes is away");
  await testGrant(store.db, "mert", ada, "message");
  assert.equal(await runStands(server(), ada, routine), false, "still mert's");
  assert.ok(!(await tool("note_work", { op: "may_schedule", id: "abc123" }, at)).ok);
  assert.ok(
    (await tool("note_work", { op: "may_schedule", id: "abc123" }, { session: "s2", turn: "t2" }))
      .ok,
  );
  assert.equal(await runStands(server(), ada, routine), true);
});

test("a Bot writes only over its own link and only for a person who may talk with the other Bot", async () => {
  const main = botIdOf(hub, "default");
  const link = (from: string, to: string, allowed = true) =>
    store.db.transaction((tx) =>
      writeLinkIn(tx, { kind: "system", id: null }, { from, to }, allowed),
    );
  const write = async (at: At, ...to: string[]) => (await tool("note_message", { to }, at)).ok;
  running.set("s-olga", "person:olga/1").set("s-mert", "person:mert/1");
  await Promise.all([begin("s-olga", "t1"), begin("s-mert", "t2")]);
  const olga = { session: "s-olga", turn: "t1" };
  const mert = { session: "s-mert", turn: "t2" };
  await link(bora, ada);
  assert.equal(await write(olga, "bora"), false, "the way back is another link");
  await link(ada, bora);
  await testConversation(store.db, "olga", bora);
  assert.equal(await write(olga, "bora"), true);
  assert.equal(await write(mert, "bora"), false, "mert may not talk with Bora");
  assert.equal(await write({ session: "s-olga", turn: "t0" }, "bora"), false, "nobody asks");
  await link(bora, main);
  assert.equal(await write(olga, "default"), false, "a link of Bora's is not Ada's");
  assert.equal(await write(olga, "bora", "default"), false, "one refused name stops the call");
  const asked = await tool("ask_teammate", { teammate: bora, message: "?" }, mert);
  assert.equal(asked.ok, false);
  await testGrant(store.db, "mert", bora, "message");
  assert.equal(
    await write(mert, "bora"),
    false,
    "Bora's Hermes did not say it keeps two people apart",
  );
  await testGrant(store.db, "olga", bora);
  const theirs = await tool("note_message", { to: ["bora"] }, mert);
  assert.match(errorOf(theirs), /ask_teammate/, "Bora's Bot Chat is olga's");
  await link(ada, bora, false);
  assert.equal(await write(mert, "bora"), false);
});

test("a Bot's notes on a person open in that person's own conversation and nowhere else", async () => {
  running.set("own-mert", "person:mert/1").set("own-olga", "person:olga/1");
  await Promise.all([begin("own-mert", "t1"), begin("own-olga", "t2")]);
  await testGrant(store.db, "olga", ada, "message");
  await testConversation(store.db, "mert", ada, "own-mert");
  await testConversation(store.db, "olga", ada, "own-olga");
  const whose = async (at: At) => {
    const answer = await tool("whose_notes", {}, at);
    assert.ok(answer.ok);
    return z.object({ result: z.object({ notes: z.string().nullable() }) }).parse(answer.body)
      .result.notes;
  };
  const [his, hers] = await Promise.all([
    whose({ session: "own-mert", turn: "t1" }),
    whose({ session: "own-olga", turn: "t2" }),
  ]);
  assert.match(his ?? "", /^[0-9a-f]{32}$/);
  assert.ok(hers && hers !== his);
  // As a turn starts, before the gate ties it to its message.
  assert.equal(await whose({ session: "own-mert", turn: "t0" }), his);
  assert.equal(await whose({ turn: "t1" }), null, "no session");
  running.set("own-mert", "delivery-1");
  assert.equal(await whose({ session: "own-mert", turn: "t0" }), null, "nobody's turn");
  // Olga's turn in a session that is on record as Mert's.
  running.set("own-mert", "person:olga/2");
  await begin("own-mert", "t3");
  await assert.rejects(whose({ session: "own-mert", turn: "t3" }), "Hermes is away, so no answer");
});

test("every read open to a turn without a person is an action a Bot can run", () => {
  const actions = actionsOf(appRouter);
  for (const name of UNASKED_READS) {
    const entry = actions.get(name);
    assert.ok(entry && "action" in entry && entry.action.access === "anyone", name);
  }
});
