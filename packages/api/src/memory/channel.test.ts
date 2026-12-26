import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test, type TestContext } from "node:test";

import { botBinding, hermesInstallation } from "@novogent/db/schema/installations";
import { memoryService, memorySpace } from "@novogent/db/schema/memory";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesApiError, HermesHub, type HermesApiRequest } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { call } from "@orpc/server";
import { eq } from "drizzle-orm";

import { testConversation, testPerson } from "../access/access.fixtures";
import { recordAuthority } from "../access/authority";
import { runAction } from "../bot-calls";
import { ToolRefusal } from "../company/desk";
import type { Run } from "../company/callbacks";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import { executePlugin } from "../company/channel";
import { submissionAt } from "../company/turn";
import type { BotCaller, ServerContext } from "../context";
import { appRouter } from "../routers";
import { runMemoryOp, runMemoryTool, type TurnBehind } from "./channel";
import { readEnds } from "./ends";
import { isMemoryReview, REVIEW_PROMPT } from "./review";
import { refuseReviewForget } from "./review-limit";
import { recordMemoryWrite } from "./writes";
import { MEMORY_ROW, memoryOf } from "./runtime";

// Whose words a turn carries, as Hermes and the records say it, decides which memory it may write.

let store: TestDatabase;
let hub: HermesHub;
/** The Bots' list is written into the Hermes home for the plugin to read. */
let home: string;
let ada: string;
let sessions: { id: string; source: string; title?: string }[];
let jobs: Record<string, unknown>[];

beforeEach(async () => {
  store = createTestDatabase();
  home = mkdtempSync(join(tmpdir(), "novogent-memory-"));
  hub = new HermesHub({
    install: { home, agentDir: "unused", bin: "unused", version: HERMES_MIN_VERSION },
  });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
  sessions = [];
  jobs = [];
  hub.api.request = async <T>(_method: string, path: string, request: HermesApiRequest<T>) => {
    if (path.startsWith("/api/sessions/")) {
      const id = decodeURIComponent(path.slice("/api/sessions/".length));
      const found = sessions.find((session) => session.id === id);
      if (!found) throw new HermesApiError("Session not found", 404);
      return request.schema.parse(found);
    }
    if (path === "/api/cron/jobs") return request.schema.parse(jobs);
    throw new Error("Unexpected Hermes call");
  };
  await store.db.insert(memoryService).values({
    id: MEMORY_ROW,
    enabled: true,
    url: "http://honcho.test",
    recallTokens: 1200,
    memoryBot: ada,
  });
  await store.db.insert(memorySpace).values(
    (["company", "private"] as const).map((kind) => ({
      id: kind,
      serviceId: MEMORY_ROW,
      kind,
      workspace: kind,
      key: "key",
    })),
  );
});
afterEach(async () => {
  await hub.close();
  store.close();
  rmSync(home, { recursive: true, force: true });
});

const server = (): ServerContext => ({
  db: store.db,
  trustedOrigins: [],
  hermes: async () => hub,
});

/** A Honcho that keeps what it is given. */
function keepsFacts(t: TestContext) {
  const stored: Record<string, unknown>[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith("/conclusions") && options.method === "POST") {
      const { conclusions } = JSON.parse(String(options.body));
      const made = conclusions.map((each: object) => ({
        ...each,
        id: `c${stored.length + 1}`,
        level: "explicit",
        created_at: "2026-12-01T00:00:00Z",
      }));
      stored.push(...made);
      return Response.json(made);
    }
    const fact = stored.find(({ id }) => pathname.endsWith(`/conclusions/${String(id)}`));
    if (fact) return Response.json(fact);
    return Response.json({ id: "p", items: [], total: 0, page: 1, pages: 1 });
  });
  return stored;
}

const turn = (caller: Partial<BotCaller> = {}, run?: Run): TurnBehind => ({
  caller: async () => ({ profile: ada, person: null, ...caller }),
  run,
});
const save = (
  memory: string,
  behind: TurnBehind,
  { id = "s1", title = null }: { id?: string; title?: string | null } = {},
) =>
  runMemoryTool(
    server(),
    ada,
    { name: "memory_save", args: { memory, fact: "Ships on Fridays.", guessed: false } },
    { id, title },
    behind,
  );

test("a person's turn recalls before its message is stored and is kept under their name after it ended", async (t) => {
  await testPerson(store.db, "olga", { owner: true });
  // The memory Bot's own turns are not kept.
  await store.db.update(memoryService).set({ memoryBot: null });
  const sent: { path: string; body: string }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const { pathname } = new URL(url);
    sent.push({ path: pathname, body: String(options.body ?? "") });
    if (pathname.endsWith("/conclusions/query"))
      return Response.json(
        pathname.includes("/company/")
          ? [
              {
                id: "c1",
                content: "Invoices go out on Fridays.",
                observer_id: "company",
                observed_id: "company",
                level: "explicit",
                created_at: "2026-12-01T00:00:00Z",
              },
            ]
          : [],
      );
    return Response.json({ id: "p", items: [], total: 0, page: 1, pages: 1 });
  });
  let running: string | null = "person:olga/1";
  let rows: { role: string; row_id: number; display_metadata: object }[] = [];
  const bot = {
    runningSubmission: async () => running,
    redirectedBy: async () => null,
    transcript: async () => ({ rows, nextCursor: null }),
  };
  const provider = (op: string, args: Record<string, unknown>) =>
    executePlugin(
      {
        server: server(),
        markdown: () => assert.fail("Unexpected reply"),
        viewNamed: () => assert.fail("Unexpected view"),
      },
      ada,
      {
        signal: AbortSignal.timeout(10_000),
        proof: (at = "running") => submissionAt(bot, "s1", at),
        files: () => assert.fail("No files"),
      },
      { route: { kind: "memory", op }, args, session: "s1" },
    );
  const author = { id: "person:olga", name: "Olga" };
  const recalled = await provider("recall", { query: "When do invoices go out?", author });
  assert.match(JSON.stringify(recalled), /Invoices go out on Fridays/);

  running = null;
  const finished = () =>
    provider("turn", { event_id: randomUUID(), user: "Thanks", assistant: "Sure", author });
  const writers = () =>
    sent
      .filter(({ path }) => path.endsWith("/messages"))
      .map(({ body }) => /"peer_id":"(\w+)-/.exec(body)?.[1]);
  // A messaging app's own user may carry that ID; no message of Olga's is in this chat yet.
  await finished();
  rows = [{ role: "user", row_id: 1, display_metadata: { submission_id: "person:olga/1" } }];
  await finished();
  assert.deepEqual(writers(), ["guest", "person"]);
});

test("a turn Honcho did not keep may come again, and one it may have kept may not", async (t) => {
  await testPerson(store.db, "olga", { owner: true });
  await store.db.update(memoryService).set({ memoryBot: null });
  let answer: () => Response = () => new Response("", { status: 500 });
  t.mock.method(globalThis, "fetch", async (url: string) =>
    new URL(url).pathname.endsWith("/messages")
      ? answer()
      : Response.json({ id: "p", items: [], total: 0, page: 1, pages: 1 }),
  );
  const bring = (event_id: string) =>
    runMemoryOp(
      server(),
      ada,
      {
        op: "turn",
        args: { event_id, session_title: null, author: null, user: "Hi", assistant: "Hello" },
      },
      "s1",
      turn(),
    );
  const event = randomUUID();
  assert.deepEqual(await bring(event), { kept: false });
  answer = () => Response.json({});
  assert.deepEqual(await bring(event), {});
  answer = () => new Response("", { status: 504 });
  const lost = randomUUID();
  await assert.rejects(bring(lost), ToolRefusal);
  answer = () => Response.json({});
  await assert.rejects(bring(lost), ToolRefusal, "it could be kept twice");
});

test("a card writes company memory only while somebody stands behind it", async (t) => {
  keepsFacts(t);
  await testPerson(store.db, "olga", { owner: true });
  await testPerson(store.db, "mert");
  const card: Run = { kind: "card", id: "t1" };
  await assert.rejects(save("company", turn({}, card)), ToolRefusal);
  await assert.rejects(save("company", turn({ work: { userId: "gone" } }, card)), ToolRefusal);
  const kept = await save("company", turn({ work: { userId: "mert" } }, card));
  assert.equal(kept.memory, "company");
});

test("a conversation from a messaging app saves nothing at a company of one", async (t) => {
  keepsFacts(t);
  await testPerson(store.db, "olga", { owner: true });
  // Hermes gives the last three to a session it has no source for, which may be an app's.
  for (const source of ["telegram", "import", "recovered", "unknown"]) {
    sessions = [{ id: "s1", source }];
    await assert.rejects(save("own", turn()), /messaging app/);
    await assert.rejects(save("company", turn()), /messaging app/);
  }
  // A turn nobody asked for in a conversation of Novogent's own keeps to the Bot's memory.
  sessions = [{ id: "s1", source: "desktop" }];
  await assert.rejects(save("company", turn()), /does not write company/);
  assert.equal((await save("own", turn())).saved, true);
});

test("a linked workspace opens only in an owner's own turn on the company's own computer", async (t) => {
  const reached = new Set<string>();
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const { pathname } = new URL(url);
    const [, workspace = ""] = /\/workspaces\/([^/]+)/.exec(pathname) ?? [];
    reached.add(workspace);
    if (pathname.endsWith("/conclusions/query")) return Response.json([]);
    return Response.json({ id: "p", items: [], total: 0, page: 1, pages: 1 });
  });
  await store.db.insert(memorySpace).values({
    id: "linked",
    serviceId: MEMORY_ROW,
    kind: "linked",
    workspace: "elsewhere",
    key: "key",
    label: "Elsewhere",
  });
  const { user: owner } = await testPerson(store.db, "olga", { owner: true, on: [ada] });
  const { user: member } = await testPerson(store.db, "mert", { on: [ada] });
  const opened = async (behind: TurnBehind) => {
    reached.clear();
    const args = { query: "shipping", memory: "all" };
    await runMemoryTool(
      server(),
      ada,
      { name: "memory_search", args },
      { id: "s1", title: null },
      behind,
    );
    return reached.has("elsewhere");
  };
  assert.equal(await opened(turn({ person: owner })), true);
  assert.equal(await opened(turn({ person: member })), false);
  const routine: Run = { kind: "routine", id: "r1" };
  assert.equal(await opened(turn({ work: { userId: "olga" } }, routine)), false);

  const second = randomUUID();
  await store.db
    .insert(hermesInstallation)
    .values({ id: second, identity: "b".repeat(32), primary: false });
  await store.db
    .update(botBinding)
    .set({ installationId: second })
    .where(eq(botBinding.botId, ada));
  assert.equal(await opened(turn({ person: owner })), false, "that computer names the turn itself");
});

test("a topic titled like a group is no seat in it, and the seat Hermes hides is", async (t) => {
  keepsFacts(t);
  const { user } = await testPerson(store.db, "olga", { owner: true });
  hub.bot("default").call = async (method, _params, schema) => {
    assert.equal(method, "groups.state");
    const member = { member_id: ada.replace("~", ":"), profile: "ada", handle: "ada" };
    return schema.parse({
      room: { room_id: "r1", name: "Launch", members: [member], created_at: 1 },
    });
  };
  const seat = { id: "s1", title: "Group: r1" };
  for (const found of [[], [{ ...seat, source: "desktop" }], [{ ...seat, source: "api_server" }]]) {
    sessions = found;
    await assert.rejects(save("group", turn({ person: user }), seat), /not a group's/);
  }
  sessions = [{ ...seat, source: "bot_room" }];
  assert.equal((await save("group", turn({ person: user }), seat)).memory, "group:r1");
});

test("the review's words in a member's routine or beside a check give it no review rights", async () => {
  await testPerson(store.db, "olga", { owner: true });
  await testPerson(store.db, "mert");
  const review = { id: "review", name: "Memory review", prompt: REVIEW_PROMPT, profile: "ada" };
  const run: Run = { kind: "routine", id: "review" };
  const work = { kind: "routine", botId: ada, routineId: "review" } as const;
  jobs = [review];
  assert.equal(await isMemoryReview(server(), ada, run), true, "as the server makes it");
  await recordAuthority(store.db, work, "olga");
  assert.equal(await isMemoryReview(server(), ada, run), true, "an owner moved its time");
  for (const other of ["mert", null]) {
    await recordAuthority(store.db, work, other);
    assert.equal(await isMemoryReview(server(), ada, run), false);
  }
  await recordAuthority(store.db, work, "olga");
  jobs = [{ ...review, script: "feed.sh" }];
  assert.equal(await isMemoryReview(server(), ada, run), false);
  jobs = [{ ...review, context_from: ["self"] }];
  assert.equal(await isMemoryReview(server(), ada, run), true, "its own last report");
  jobs = [{ ...review, context_from: ["feed"] }];
  assert.equal(await isMemoryReview(server(), ada, run), false);
});

test("a Bot gives a fact its last day, and none that has passed", async (t) => {
  const olga = await testPerson(store.db, "olga", { owner: true });
  const stored = keepsFacts(t);
  const behind = turn({ person: olga.user });
  const saveUntil = (until: string) =>
    runMemoryTool(
      server(),
      ada,
      {
        name: "memory_save",
        args: { memory: "own", fact: "Mert is allergic to nuts.", until, guessed: true },
      },
      { id: "s1", title: null },
      behind,
    );
  await assert.rejects(saveUntil("2020-01-05"), ToolRefusal);
  assert.equal(stored.length, 0);
  const { id, memory } = await saveUntil("2999-01-05");
  const end = (await readEnds(store.db, String(memory), [String(id)])).get(String(id));
  assert.deepEqual(end, { until: "2999-01-05", guessed: true, asks: true });
});

test("a person reads and takes back what a Bot kept about them, in a memory they may not open", async (t) => {
  const stored = keepsFacts(t);
  await testPerson(store.db, "olga", { owner: true });
  const mert = await testPerson(store.db, "mert", { on: [ada] });
  await testConversation(store.db, "mert", ada, "s1", false);
  await save("own", turn({ person: mert.user }));
  assert.equal(stored.length, 1);
  const as = { context: { ...server(), session: mert } };
  const input = { botId: ada, topic: "s1", since: 0 };
  // The note is kept beside the turn, which does not wait for it.
  let { notes } = await call(appRouter.memory.replyNotes, input, as);
  for (let tries = 0; notes.length === 0 && tries < 50; tries++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    ({ notes } = await call(appRouter.memory.replyNotes, input, as));
  }
  const [note] = notes;
  assert.ok(note?.kind === "wrote");
  assert.deepEqual([note.act, note.state, note.text], ["saved", "latest", "Ships on Fridays."]);
  const { facts } = await call(appRouter.memory.replyFacts, { notes: [note.id] }, as);
  assert.equal(facts[0]?.fact?.text, "Ships on Fridays.");
  await assert.rejects(call(appRouter.memory.facts, { memory: `bot:${ada}` }, as), {
    code: "NOT_FOUND",
  });
  await call(appRouter.memory.undoChange, { id: note.change }, as);
  const after = await call(appRouter.memory.replyNotes, input, as);
  assert.ok(after.notes[0]?.kind === "wrote" && after.notes[0].state === "undone");
  assert.equal(after.notes[0].text, null);
});

test("a review forgets at most a fifth of a memory, and nothing about health", async () => {
  const fact = (content: string) => ({
    factMemory: async () => ({
      ref: { kind: "company" as const },
      conclusion: {
        id: "f1",
        content,
        observer_id: "company",
        observed_id: "company",
        level: "explicit",
        created_at: "2026-12-01T00:00:00Z",
      },
    }),
    noteCount: async () => 9,
  });
  const plain = fact("Invoices go out on Fridays.");
  const forget = (id: string) =>
    recordMemoryWrite(
      store.db,
      { kind: "bot", id: ada },
      {
        memory: "company",
        before: { id, text: "Old.", observer: "company", observed: "company" },
        after: null,
      },
    );
  await assert.rejects(
    refuseReviewForget(store.db, fact("Ayla has asthma."), ada, "f1"),
    ToolRefusal,
  );
  await forget("a");
  await refuseReviewForget(store.db, plain, ada, "f1");
  await forget("b");
  await assert.rejects(refuseReviewForget(store.db, plain, ada, "f1"), ToolRefusal);
});

test("a Bot cannot change shared memory through a person's actions once others have accounts", async (t) => {
  const stored = keepsFacts(t);
  const owner = await testPerson(store.db, "olga", { owner: true, on: [ada] });
  const input = { memory: "company", text: "Ships on Fridays." };
  const asBot = (action: string, given: Record<string, unknown>) =>
    runAction(server(), { profile: ada, person: owner.user }, { action, input: given });
  await asBot("memory.saveFact", input);
  assert.equal(stored.length, 1, "one person alone has no one to spread it to");

  await testPerson(store.db, "mert");
  const own = { context: { ...server(), session: owner } };
  const { id, change } = await call(appRouter.memory.saveFact, input, own);
  assert.equal(stored.length, 2, "a person's own device still writes it");
  for (const [action, given] of [
    ["memory.saveFact", input],
    ["memory.editFact", { ...input, id }],
    ["memory.editFact", { ...input, id, until: "2020-01-05" }],
    ["memory.forgetFact", { memory: "company", id }],
    ["memory.undoChange", { id: change }],
  ] as const)
    await assert.rejects(asBot(action, given), /a person changes it on the Memory page/, action);
  assert.equal(stored.length, 2);
  await asBot("memory.saveFact", { ...input, memory: "person:olga" });
  assert.equal(stored.length, 3, "nobody else reads the person's own memory");
  assert.equal(await memoryOf(server()), await memoryOf(server()), "the tools keep their service");
});
