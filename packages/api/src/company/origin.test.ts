import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, afterEach, test } from "node:test";

import { boardRoute, goal } from "@novogent/db/schema/goals";
import { botBinding } from "@novogent/db/schema/installations";
import { userAppearance } from "@novogent/db/schema/appearance";
import { memoryService } from "@novogent/db/schema/memory";
import { trash } from "@novogent/db/schema/trash";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub, routineHooks } from "@novogent/hermes";
import { z } from "zod";

import { writeLinkIn } from "@novogent/auth/bot-access";
import { BOT_CHAT } from "@novogent/auth/conversations";
import { openSharedIn } from "@novogent/auth/shared-conversations";

import { testConversation, testGrant, testPerson } from "../access/access.fixtures";
import { authorityOf, recordAuthority } from "../access/authority";
import { UNASKED_READS } from "../access/unasked";
import { actionsOf } from "../bot-calls";
import { REVIEW_PROMPT } from "../memory/review";
import { MEMORY_ROW } from "../memory/runtime";
import { appRouter } from "../routers";
import type { Run, Sender } from "./callbacks";
import { executePlugin } from "./channel";
import { decisionDesk, readDecision } from "./decisions";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { writeAccountIn } from "./messaging-accounts";
import { anothersRoutine, raisedFor, runStands } from "./origin";
import { REVIEWS } from "./reports";
import { holdRoutine } from "./routines.fixtures";

// Whose rights a Bot's tool call takes, through the entry both of the plugin's transports use.
// Hermes is one line here, which person's message runs in a session now, and for a routine's run
// also the routine and its webhook (`hermesHolds`).

let store: TestDatabase;
let hub: HermesHub;
/** A saved goal is written into the Hermes home for Bots to read. */
let home: string;
let ada: string;
let bora: string;
let reached: number;
let scheduling: boolean;
/** The submission Hermes says runs in each session. */
let running: Map<string, string>;

beforeEach(async () => {
  store = createTestDatabase();
  home = mkdtempSync(join(tmpdir(), "novogent-origin-"));
  hub = new HermesHub({ install: { home, bin: "unused", agentDir: "unused" } });
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  [ada, bora] = [botIdOf(hub, "ada"), botIdOf(hub, "bora")];
  running = new Map();
  reached = 0;
  scheduling = false;
  await testPerson(store.db, "olga", { owner: true, on: [ada, bora] });
  await testPerson(store.db, "mert", { on: [ada] });
});
afterEach(async () => {
  await hub.close();
  store.close();
  rmSync(home, { recursive: true, force: true });
});

const server = () => ({
  db: store.db,
  hermes: () => {
    reached += 1;
    return scheduling
      ? Promise.resolve(hub)
      : Promise.reject(new Error("Hermes is not part of this test"));
  },
  trustedOrigins: [],
});

const ROUTINE: Run = { kind: "routine", id: "abc123" };
/** Puts a Hermes there that holds `ROUTINE` for Ada, whose webhook is on, off or absent. */
function hermesHolds(hook: "on" | "off" | null = null) {
  scheduling = true;
  holdRoutine(hub, { profile: "ada", id: ROUTINE.id }, hook);
}

interface At {
  session?: string;
  turn?: string;
  run?: Run;
  sender?: Sender;
}
const proofOf = (at: At) => async () => (at.session ? (running.get(at.session) ?? null) : null);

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
/**
 * What comes before the first tool of a person's turn: Novogent records a conversation nobody holds
 * as the writer's before it sends their message, and the plugin's gate ties the turn to it.
 */
const begin = async (session: string, turn: string) => {
  const writer = /^person:([^/]+)/.exec(running.get(session) ?? "")?.[1];
  if (writer) await testConversation(store.db, writer, ada, session);
  const answer = await tool("check_authority", { revision: null, acts: true }, { session, turn });
  assert.deepEqual(answer, { ok: true, body: { result: { allowed: true } } });
};
const run = (action: string, input: unknown, at: At) =>
  tool("run_novogent_action", { action, input }, at);

const openShared = (id: string, kind: "group" | "topic", createdBy: string, ...people: string[]) =>
  store.db.transaction((tx) =>
    openSharedIn(tx, { kind: "system", id: null }, { id, kind, createdBy, botIds: [ada], people }),
  );
/** Has Ada's Hermes hold `botChat` as its Bot Chat, and each of `topics` by the session it names. */
function hermesChats(botChat: string, topics: Record<string, string> = {}) {
  scheduling = true;
  Object.assign(hub.bot("ada"), {
    openBotChat: async () => ({ sessionId: botChat, storedSessionId: botChat }),
    topicOf: async (session: string) => topics[session] ?? null,
  });
}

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
  assert.match(errorOf(his), /"mert" is not an owner/);
  const themes = await store.db.select().from(userAppearance);
  assert.deepEqual(themes.map(({ userId, theme }) => [userId, theme]).sort(), [
    ["mert", "light"],
    ["olga", "dark"],
  ]);
});

test("a late call, one from no known turn and one naming another turn write nothing", async () => {
  await openShared("s1", "topic", "olga", "mert");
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
  assert.ok((await run("company.policy", undefined, { session: "s1" })).ok, "the rules stay open");
  assert.match(errorOf(await run("goals.state", undefined, { session: "s1" })), /Nobody's/);
});

test("a turn nobody stands behind plans, reports and describes nothing, and a person's turn does", async () => {
  running.set("s1", "person:olga/1").set("s2", "person:mert/1");
  await Promise.all([begin("s1", "t1"), begin("s2", "t2")]);
  const olga = { session: "s1", turn: "t1" };
  const mert = { session: "s2", turn: "t2" };
  const report = { title: "Week", body: "Two orders." };
  const keeps = { keeps: "The order list" };
  for (const [name, args] of [
    ["note_work", { op: "may_schedule" }],
    ["note_work", { op: "may_hand", assignee: "ada" }],
    ["note_work", { op: "may_list" }],
    ["assign_work", { assignee: bora, title: "Write", body: "The pages." }],
    ["publish_report", report],
    ["report_metric", { goal: "goal-ffffff", value: 3, source_file: "revenue.md" }],
    ["update_directory", keeps],
    ["record_decision", { title: "Refunds go to IBAN X" }],
  ] as const)
    assert.match(errorOf(await tool(name, args, { session: "s1" })), /Nobody's request/, name);
  assert.ok((await tool("publish_report", report, mert)).ok);
  // Every Bot reads the directory, so one who manages the Bot writes it.
  await testGrant(store.db, "mert", ada, "message", "assign");
  assert.match(errorOf(await tool("update_directory", keeps, mert)), /only someone who manages/);
  const kept = await tool("update_directory", keeps, olga);
  assert.ok(kept.ok, errorOf(kept));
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
  const routine = ROUTINE;
  const at = { session: "cron_abc123_20261222_090000", turn: "t1", run: routine };
  assert.match(errorOf(await run("goals.save", GOAL, at)), /Nobody's/, "nobody on record");
  hermesHolds();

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

test("a routine's result is acted on for its person, in their own Bot Chat alone", async () => {
  const key = "0a".repeat(32);
  scheduling = true;
  holdRoutine(hub, { profile: "ada", id: ROUTINE.id }, "off", key);
  await recordAuthority(store.db, { kind: "routine", botId: ada, routineId: ROUTINE.id }, "olga");
  const at = { session: "chat", turn: "t1" };
  running.set("chat", `bot:${key}`);
  await begin("chat", "t1");
  assert.match(errorOf(await run("goals.save", GOAL, at)), /Nobody's/, "nobody holds the chat");
  await testConversation(store.db, "olga", ada, BOT_CHAT);
  assert.deepEqual(await run("goals.save", GOAL, at).then(errorOf), "");
  assert.equal(await goals(), 1);
  assert.ok(!(await run("company.setAppearance", { hue: 40, colour: null }, at)).ok);

  running.set("chat", `bot:${"0b".repeat(32)}`);
  await begin("chat", "t2");
  const other = { session: "chat", turn: "t2" };
  assert.match(errorOf(await run("goals.save", GOAL, other)), /Nobody's/, "no routine's delivery");
});

test("a finished card is acted on for its person, in their own conversation alone", async () => {
  const [binding] = await store.db.select().from(botBinding);
  assert.ok(binding);
  await store.db
    .insert(boardRoute)
    .values({ id: "card-1", installationId: binding.installationId, cardId: "t_0a1b2c3d" });
  hermesChats("bot-chat");
  running.set("mine", "card:t_0a1b2c3d:a1").set("other", "card:t_0a1b2c3d:a2");
  const mine = { session: "mine", turn: "t1" };
  await testConversation(store.db, "olga", ada, "mine");
  await testConversation(store.db, "mert", ada, "other");
  await begin("mine", "t1");
  await begin("other", "t2");
  assert.match(errorOf(await run("goals.save", GOAL, mine)), /Nobody's/, "nobody on record");
  await recordAuthority(store.db, { kind: "card", cardId: "card-1" }, "olga");
  assert.equal(errorOf(await run("goals.save", GOAL, mine)), "");
  const other = { session: "other", turn: "t2" };
  assert.match(errorOf(await run("goals.save", GOAL, other)), /Nobody's/, "another's chat");
  assert.equal(await goals(), 1);
});

test("a routine a webhook starts works for its person without managing a Bot", async () => {
  const at = { session: "cron_abc123_20261222_090000", turn: "t1", run: ROUTINE };
  await recordAuthority(store.db, { kind: "routine", botId: ada, routineId: ROUTINE.id }, "olga");
  const teaches = async () => errorOf(await tool("may_teach", { company: false }, at));
  assert.match(await teaches(), /manages you/, "Hermes does not say, so it counts as outside");
  hermesHolds("on");
  assert.ok((await run("goals.save", GOAL, at)).ok);
  assert.equal(await goals(), 1);
  assert.match(await teaches(), /manages you/);
  hermesHolds("off");
  assert.equal(await teaches(), "");
});

test("nobody puts words into another person's routine: a run changes none, a person's turn may", async () => {
  hermesHolds();
  running.set("s1", "person:olga/1");
  await begin("s1", "t1");
  const olga = { session: "s1", turn: "t1" };
  const note = async (args: Record<string, unknown>, at: At) =>
    errorOf(await tool("note_work", args, at));
  const theirs = { kind: "routine", botId: ada, routineId: "def456" } as const;
  await recordAuthority(store.db, { ...theirs, routineId: ROUTINE.id }, "olga");
  await recordAuthority(store.db, theirs, "mert");
  const working = { session: "cron_abc123_20261222_090000", turn: "t1", run: ROUTINE };
  const id = theirs.routineId;
  const byRun = { profile: ada, person: null, work: { userId: "olga" } };
  assert.equal(await anothersRoutine(server(), byRun, ada, id), true);
  assert.equal(await anothersRoutine(server(), byRun, ada, ROUTINE.id), false, "its own");
  assert.match(await note({ op: "may_start", id }, working), /not the work of the person/);
  assert.match(await note({ op: "may_start", id }, olga), /not the work of the person/);
  assert.equal(await authorityOf(store.db, theirs), "mert");
  assert.equal(await note({ op: "may_schedule" }, working), "", "its own work goes on");
  assert.equal(await note({ op: "may_start", id: ROUTINE.id }, working), "");
});

test("nobody puts words into the memory Bot's own review, whose run opens every memory", async () => {
  await store.db.insert(memoryService).values({
    id: MEMORY_ROW,
    enabled: true,
    url: "http://honcho.test",
    recallTokens: 1200,
    memoryBot: ada,
  });
  scheduling = true;
  const job = { id: "review", profile: "ada", prompt: REVIEW_PROMPT };
  hub.api.request = async (_method, path, { schema }) => {
    assert.equal(path, "/api/cron/jobs");
    return schema.parse([job]);
  };
  running.set("s1", "person:olga/1").set("s2", "person:mert/1");
  await Promise.all([begin("s1", "t1"), begin("s2", "t2")]);
  const olga = { session: "s1", turn: "t1" };
  const start = async (at: At) =>
    errorOf(await tool("note_work", { op: "may_start", id: job.id }, at));
  assert.match(await start({ session: "s2", turn: "t2" }), /not the work of the person/);
  assert.match(await start(olga), /not the work of the person/, "nobody is on record");
  await recordAuthority(store.db, { kind: "routine", botId: ada, routineId: job.id }, "olga");
  assert.match(await start(olga), /not the work of the person/, "an owner moved its time");
  job.prompt = "Say good morning.";
  assert.equal(await start(olga), "", "an owner made it their own work");
});

test("what a Bot raises with no known person goes to somebody in that conversation, or nowhere", async () => {
  await openShared("g-1", "group", "mert");
  await openShared("shared-1", "topic", "mert");
  const raised = (session: { id: string; title: string | null }, topic: string | null = null) =>
    raisedFor(server(), ada, session, topic);
  const topic = { id: "shared-1", title: null };
  assert.equal(await raised(topic, topic.id), "mert");
  const seated = { id: "seat", title: "Group: g-1" };
  await assert.rejects(raised(seated), /cannot bring this/, "Hermes is away, so it may be a seat");
  let from = "bot_room";
  scheduling = true;
  hub.api.request = async (_method, path, { schema }) => {
    assert.equal(path, "/api/sessions/seat");
    return schema.parse({ id: "seat", source: from });
  };
  await assert.rejects(raised(seated), /cannot bring this to anyone/);
  from = "telegram";
  hermesChats("ada-chat");
  assert.equal(await raised(seated), null, "a stranger's chat with a group's title is no seat");
  await assert.rejects(raised({ id: "bg_1a2b3c", title: null }), /cannot bring this/);
  await testGrant(store.db, "mert", ada);
  await assert.rejects(raised(topic, topic.id), /cannot bring this/);
  await testConversation(store.db, "olga", ada, "topic-1");
  assert.equal(await raised({ id: "topic-1", title: null }, "topic-1"), "olga");
});

test("Hermes's own routine and card tools ask for the same rights", async () => {
  running.set("s1", "person:mert/1");
  await begin("s1", "t1");
  const at = { session: "s1", turn: "t1" };
  assert.ok((await tool("note_work", { op: "may_schedule" }, at)).ok);
  assert.ok((await tool("note_work", { op: "may_hand", assignee: "ada" }, at)).ok);
  assert.ok(!(await tool("note_work", { op: "may_hand", assignee: "bora" }, at)).ok);
  await testGrant(store.db, "mert", ada, "message");
  assert.ok(!(await tool("note_work", { op: "may_schedule" }, at)).ok);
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
  // Olga talked with Bora once, so its Hermes is asked again, and now says yes.
  scheduling = true;
  const kept = {
    memory: { memory_enabled: false, user_profile_enabled: false },
    auxiliary: { background_review: { enabled: false } },
    plugins: { entries: { novogent: { settings: { kept_apart: "on" } } } },
  };
  hub.api.request = async (_method, _path, { schema }) => schema.parse(kept);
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

test("a person's words in somebody else's conversation give its turn none of their rights", async () => {
  await testConversation(store.db, "mert", ada, "s-mert");
  await testConversation(store.db, "olga", ada);
  hermesChats("s-chat", { "s-later": "s-mert" });
  running.set("s-mert", "person:olga/1").set("s-later", "person:olga/2");
  await begin("s-mert", "t1");
  const write = async (at: At) => errorOf(await run("goals.save", GOAL, at));
  assert.match(await write({ session: "s-mert", turn: "t1" }), /Nobody's request/);
  // Hermes gives a chat it compacted a new id.
  const later = { session: "s-later", turn: "t2" };
  await tool("check_authority", { revision: null, acts: true }, later);
  assert.match(await write(later), /Nobody's request/);
  running.set("s-later", "person:mert/1").set("s-chat", "person:olga/3");
  const mine = { session: "s-later", turn: "t3" };
  const chat = { session: "s-chat", turn: "t4" };
  for (const at of [mine, chat]) await tool("check_authority", { revision: null, acts: true }, at);
  assert.equal(await write(mine), "");
  assert.equal(await write(chat), "", "her own Bot Chat");
});

test("silence settles a question only where somebody stands behind the turn that asked it", async () => {
  await testConversation(store.db, "olga", ada);
  hermesChats("s-chat");
  running.set("s-chat", "person:olga/1");
  const hers = { session: "s-chat", turn: "t1" };
  await tool("check_authority", { revision: null, acts: true }, hers);
  const ask = {
    title: "Which cover?",
    options: ["Blue", "Red"],
    recommendation: "Blue",
    cost_of_waiting: "A day",
    about: "none",
    silence_default: "Blue",
    deadline_minutes: 60,
  };
  const askedIn = async (at: At) => {
    const answer = await tool("escalate", ask, at);
    assert.ok(answer.ok, errorOf(answer));
    const { id } = z.object({ result: z.object({ id: z.string() }) }).parse(answer.body).result;
    return (await readDecision(store.db, id))?.silenceDefault;
  };
  assert.equal(await askedIn(hers), "1");
  assert.equal(await askedIn({}), null, "anybody may have written");
  await decisionDesk(server()).idle();
  decisionDesk(server()).stop();
});

test("a conversation starts no more turns once its person may not talk with the Bot", async () => {
  await testConversation(store.db, "mert", ada);
  await testConversation(store.db, "olga", ada, "s-olga");
  await openShared("s-both", "topic", "mert", "olga");
  const stands = async (session: string) => {
    const answer = await tool("check_authority", { revision: null }, { session, turn: "t1" });
    assert.ok(answer.ok);
    return answer.body.result;
  };
  for (const session of ["s-chat", "s-olga", "s-both"])
    assert.deepEqual(await stands(session), { allowed: true });
  assert.equal(reached, 0, "Hermes is asked only once somebody lost the Bot");
  await store.db
    .insert(trash)
    .values({ id: "gone", kind: "topic", botId: ada, topic: "s-olga", name: "Olga's" });
  assert.deepEqual(await stands("s-olga"), { allowed: false, withdrawn: true }, "it is deleted");
  await store.db.delete(trash);

  await testGrant(store.db, "mert", ada);
  hermesChats("s-chat");
  assert.deepEqual(await stands("s-chat"), { allowed: false, withdrawn: true });
  for (const session of ["s-olga", "s-both", "telegram-1"])
    assert.deepEqual(await stands(session), { allowed: true }, session);
  await testGrant(store.db, "olga", ada, "message");
  assert.deepEqual(await stands("s-both"), { allowed: false, withdrawn: true }, "nobody is left");
});

test("a person's own messaging account works for them, and no other sender or chat does", async () => {
  scheduling = true;
  const peers: Record<string, Record<string, unknown>> = {
    "tg-olga": { user_id: "4242", chat_id: "4242", chat_type: "dm" },
    "tg-other": { user_id: "777", chat_id: "777", chat_type: "dm" },
    "tg-group": { user_id: "4242", chat_id: "-100", chat_type: "group" },
    "tg-resumed": { user_id: "4242", chat_id: "4242", chat_type: "dm", created_source: "cli" },
  };
  hub.api.request = async (_method, path, { schema }) => {
    const id = path.split("/").at(-1) ?? "";
    const peer = peers[id];
    assert.ok(peer, path);
    return schema.parse({ id, source: "telegram", created_source: "telegram", ...peer });
  };
  const account = { botId: ada, platform: "telegram", id: "4242" };
  const link = (userId: string | null) =>
    store.db.transaction((tx) => writeAccountIn(tx, account, userId));
  const from = (session: string, user = "4242"): At => ({
    session,
    turn: "t1",
    sender: { platform: "telegram", user, account: user },
  });
  const save = async (at: At) => errorOf(await run("goals.save", GOAL, at));
  const nobody = /Nobody's request stands behind/;

  assert.match(await save(from("tg-olga")), nobody, "no account is anybody's yet");
  await link("olga");
  assert.equal(await save(from("tg-olga")), "");
  assert.ok(!(await run("company.setAppearance", { hue: 40, colour: null }, from("tg-olga"))).ok);
  assert.match(await save({ session: "tg-olga", turn: "t1" }), nobody, "Hermes named no sender");
  assert.match(await save(from("tg-other", "777")), nobody, "a stranger");
  assert.match(await save(from("tg-other")), nobody, "a sender Hermes's record does not hold");
  assert.match(await save(from("tg-group")), nobody, "a group chat");
  assert.match(await save(from("tg-resumed")), nobody, "a conversation begun elsewhere");
  await link("mert");
  await testGrant(store.db, "mert", ada, "message");
  assert.match(await save(from("tg-olga")), nobody, "their person may give the Bot no work");
  await link(null);
  assert.match(await save(from("tg-olga")), nobody, "a removed account");
  assert.equal(await goals(), 1);
});

test("a skill every Bot reads changes only for an owner and in Novogent's own review", async () => {
  running.set("s-olga", "person:olga/1").set("s-mert", "person:mert/1");
  await Promise.all([begin("s-olga", "t1"), begin("s-mert", "t2")]);
  const teach = async (company: boolean, at: At) =>
    errorOf(await tool("may_teach", { company }, at));
  const mert = { session: "s-mert", turn: "t2" };
  assert.equal(await teach(false, mert), "", "he manages Ada");
  assert.match(await teach(true, mert), /only an owner/);
  assert.equal(await teach(true, { session: "s-olga", turn: "t1" }), "");
  assert.match(await teach(true, { session: "s-olga", turn: "t9" }), /only an owner/);

  scheduling = true;
  const [nightly] = REVIEWS;
  assert.ok(nightly);
  const answers: Record<string, unknown> = {
    "/api/cron/jobs": [{ id: ROUTINE.id, profile: "ada", prompt: nightly.prompt }],
    "/api/config": {},
    "/api/webhooks": { subscriptions: [] },
  };
  hub.api.request = async (_method, path, { schema }) => schema.parse(answers[path]);
  const review = { session: "cron_abc123_20261222_090000", turn: "t3", run: ROUTINE };
  assert.match(await teach(true, review), /only an owner/, "nobody chose who reviews");
  await recordAuthority(store.db, { kind: "reviews", botId: ada }, "olga");
  assert.equal(await teach(true, review), "");
  // A person who rewrites the routine makes it their own work, and an owner's work may teach.
  const routine = { kind: "routine", botId: ada, routineId: ROUTINE.id } as const;
  await recordAuthority(store.db, routine, "mert");
  assert.match(await teach(true, review), /only an owner/);
  await recordAuthority(store.db, routine, "olga");
  assert.equal(await teach(true, review), "");
  // What it starts from counts too: a deleted routine brings nothing, one of outside words does.
  const [job] = z.array(z.record(z.string(), z.unknown())).parse(answers["/api/cron/jobs"]);
  answers["/api/cron/jobs"] = [{ ...job, context_from: ["feed"] }];
  assert.equal(await teach(true, review), "");
  answers["/api/cron/jobs"] = [
    { ...job, context_from: ["feed"] },
    { id: "feed", profile: "ada" },
  ];
  const feed = { kind: "routine", botId: ada, routineId: "feed" } as const;
  await recordAuthority(store.db, feed, { userId: "olga", outside: true });
  assert.match(await teach(true, review), /only an owner/);
  answers["/api/cron/jobs"] = [job];
  // A webhook that is off starts nothing, but the last report may still hold what a call sent.
  const name = routineHooks.hookName("ada", ROUTINE.id);
  const description = `Starts routine ${ROUTINE.id} of ada (Novogent)`;
  const hook = { name, description, secret_set: true, signature: "github", enabled: false };
  answers["/api/webhooks"] = { subscriptions: [hook] };
  assert.equal(await teach(true, review), "");
  answers["/api/cron/jobs"] = [{ ...job, context_from: ["self"] }];
  assert.match(await teach(true, review), /only an owner/);
  answers["/api/webhooks"] = { subscriptions: [] };
  assert.equal(await teach(true, review), "");
  await recordAuthority(store.db, routine, { userId: "olga", outside: true });
  assert.match(await teach(true, review), /only an owner/);
});

test("every read open to a turn without a person is an action a Bot can run", () => {
  const actions = actionsOf(appRouter);
  for (const name of UNASKED_READS) {
    const entry = actions.get(name);
    assert.ok(entry && "action" in entry && entry.action.access === "anyone", name);
  }
});
