import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, test, type TestContext } from "node:test";

import type { Session } from "@novogent/auth";
import { memoryService, memorySpace } from "@novogent/db/schema/memory";
import { memoryShare } from "@novogent/db/schema/memory-shares";
import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";
import { HermesHub, type TranscriptRow } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { call } from "@orpc/server";

import { testConversation, testPerson } from "../access/access.fixtures";
import type { RequestChat } from "../request-card";
import type { Run } from "../company/callbacks";
import { ToolRefusal } from "../company/desk";
import { botIdOf } from "../company/identity";
import { bindTestProfiles } from "../company/identity.fixtures";
import type { ServerContext } from "../context";
import { appRouter } from "../routers";
import { memoryShareArgs } from "../schemas/memory-shares";
import { runMemoryTool } from "./channel";
import { MEMORY_ROW, memoryOf } from "./runtime";
import { answerShare, readShare } from "./share-card";

// One sentence of a private chat reaches the others on its person's own yes, and on nothing less.

let store: TestDatabase;
let hub: HermesHub;
let home: string;
let ada: string;
let olga: Session;
let mert: Session;
let ece: Session;

beforeEach(async () => {
  store = createTestDatabase();
  home = mkdtempSync(join(tmpdir(), "novogent-shares-"));
  hub = new HermesHub({
    install: { home, agentDir: "unused", bin: "unused", version: HERMES_MIN_VERSION },
  });
  await bindTestProfiles(store.db, hub, ["default", "ada"]);
  ada = botIdOf(hub, "ada");
  await store.db.insert(memoryService).values({
    id: MEMORY_ROW,
    enabled: true,
    url: "http://honcho.test",
    recallTokens: 1200,
    memoryBot: null,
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
  olga = await testPerson(store.db, "olga", { owner: true, on: [ada] });
  mert = await testPerson(store.db, "mert", { on: [ada] });
  ece = await testPerson(store.db, "ece", { on: [ada] });
  await testConversation(store.db, "mert", ada, "s-mert", false);
  await testConversation(store.db, "ece", ada, "s-ece", false);
});
afterEach(async () => {
  await hub.close();
  store.close();
  rmSync(home, { recursive: true, force: true });
});

interface Kept {
  id: string;
  content: string;
  observer_id: string;
  observed_id: string;
}

/** A Honcho that keeps, finds and deletes what it is given. */
function fakeHoncho(t: TestContext): Kept[] {
  const kept: Kept[] = [];
  let made = 0;
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    const { pathname } = new URL(url);
    const body = options.body ? JSON.parse(String(options.body)) : {};
    const shown = (each: Kept) => ({
      ...each,
      level: "explicit",
      created_at: "2026-12-01T00:00:00Z",
    });
    if (pathname.endsWith("/conclusions/query"))
      return Response.json(
        kept
          .filter(
            (each) =>
              each.observer_id === body.filters.observer_id &&
              each.observed_id === body.filters.observed_id,
          )
          .map(shown),
      );
    if (pathname.endsWith("/conclusions") && options.method === "POST") {
      const added = body.conclusions.map((each: Omit<Kept, "id">) => ({
        id: `c${++made}`,
        ...each,
      }));
      kept.push(...added);
      return Response.json(added.map(shown));
    }
    const at = kept.findIndex(({ id }) => pathname.endsWith(`/conclusions/${id}`));
    if (at >= 0 && options.method === "DELETE") {
      kept.splice(at, 1);
      return new Response(null, { status: 204 });
    }
    const found = kept[at];
    if (found) return Response.json(shown(found));
    if (/\/conclusions\/[^/]+$/.test(pathname)) return new Response("no", { status: 404 });
    return Response.json({ id: "p", items: [], total: 0, page: 1, pages: 1 });
  });
  return kept;
}

const server = (): ServerContext => ({
  db: store.db,
  trustedOrigins: [],
  hermes: async () => hub,
});
const as = (session: Session) => ({ context: { ...server(), session } });
const signedIn = (session: Session) => ({ ...server(), session });
const inCompany = (kept: Kept[]) =>
  kept.filter(({ observer_id }) => observer_id === "company").map(({ content }) => content);

const SENTENCE = "The warehouse is at Dock 4 now.";
const share = (args: { fact?: string; contradicts?: string } = {}) => ({
  name: "memory_share" as const,
  args: { fact: SENTENCE, memory: "company", guessed: false, ...args },
});
const inChatOf = (session: Session, tool: Parameters<typeof runMemoryTool>[2], run?: Run) =>
  runMemoryTool(
    server(),
    ada,
    tool,
    { id: `s-${session.user.id}`, title: null },
    { caller: async () => ({ profile: ada, person: session.user }), run },
  );

/** The person's chat as Hermes stored it, with the Bot's call in it. */
function chatHolding(tool: ReturnType<typeof share>, key: string): RequestChat {
  const rows: TranscriptRow[] = [
    { role: "user", content: "By the way, I am unhappy with my raise." },
    {
      role: "tool",
      name: tool.name,
      tool_call_id: "call-1",
      args: { ...tool.args },
      timestamp: 1000,
    },
  ];
  return {
    db: store.db,
    key,
    origins: [],
    read: async () => ({ rows, nextCursor: null }),
    tell: () => assert.fail("The Bot hears no answer"),
  };
}

async function answer(session: Session, chat: RequestChat, yes: boolean) {
  const memory = await memoryOf(server());
  assert.ok(memory);
  const at = { botId: ada, callId: "call-1" };
  const card = await readShare(signedIn(session), chat, memory, at);
  assert.ok(card.state === "waiting");
  const outcome = await answerShare(signedIn(session), chat, memory, {
    ...at,
    revision: card.revision,
    share: yes,
  });
  return { card, outcome, read: () => readShare(signedIn(session), chat, memory, at) };
}

test("a member's yes lets a colleague's Bot know the sentence, and an owner's undo takes it from everybody", async (t) => {
  const kept = fakeHoncho(t);
  await inChatOf(mert, share());
  assert.deepEqual(inCompany(kept), [], "nobody else knows it before the yes");
  const { card, outcome, read } = await answer(mert, chatHolding(share(), "mert"), true);
  assert.ok(card.state === "waiting" && card.text === SENTENCE);
  assert.equal(outcome, "shared");
  assert.deepEqual(
    kept.map(({ content, observer_id }) => [content, observer_id]),
    [[SENTENCE, "company"]],
    "the private note gives way to the shared one",
  );
  const search = () =>
    inChatOf(ece, { name: "memory_search", args: { query: "warehouse", memory: "company" } });
  assert.match(JSON.stringify(await search()), /Dock 4/);

  const { shares } = await call(appRouter.memory.newShares, undefined, as(olga));
  const [fresh] = shares;
  assert.ok(fresh?.change);
  assert.deepEqual([shares.length, fresh.text, fresh.author], [1, SENTENCE, "mert"]);
  assert.doesNotMatch(JSON.stringify(shares), /raise|s-mert|call-1/, "nothing else of the chat");
  await assert.rejects(call(appRouter.memory.newShares, undefined, as(ece)), { code: "FORBIDDEN" });

  await call(appRouter.memory.undoChange, { id: fresh.change }, as(olga));
  assert.deepEqual(inCompany(kept), []);
  assert.doesNotMatch(JSON.stringify(await search()), /Dock 4/);
  const recent = await call(appRouter.memory.shared, { memory: "company" }, as(ece));
  assert.deepEqual(recent.shares, []);
  assert.deepEqual(await read(), { state: "answered", outcome: "removed" });
});

test("a no and no answer leave the shared memory as it was, and only the person keeps the sentence", async (t) => {
  const kept = fakeHoncho(t);
  await inChatOf(mert, share());
  const chat = chatHolding(share(), "mert");
  const { outcome, read } = await answer(mert, chat, false);
  assert.equal(outcome, "private");
  assert.deepEqual(await read(), { state: "answered", outcome: "private" });
  assert.deepEqual(inCompany(kept), []);
  assert.deepEqual(
    kept.map(({ content, observed_id }) => [content, observed_id]),
    [[SENTENCE, "person-mert"]],
  );
  const [row] = await store.db.select().from(memoryShare);
  assert.equal(row?.text, null, "a no keeps no words");
});

test("a yes that was cut off before it was kept is given again without a second copy", async (t) => {
  const kept = fakeHoncho(t);
  await inChatOf(mert, share());
  const chat = chatHolding(share(), "mert");
  await answer(mert, chat, true);
  await store.db.delete(memoryShare);
  const { outcome } = await answer(mert, chat, true);
  assert.equal(outcome, "shared");
  assert.deepEqual(inCompany(kept), [SENTENCE]);
  const { shares } = await call(appRouter.memory.newShares, undefined, as(olga));
  assert.ok(shares[0]?.change);
  await call(appRouter.memory.undoChange, { id: shares[0].change }, as(olga));
  assert.deepEqual(inCompany(kept), []);
});

test("a card never holds words its person cannot see", () => {
  const read = (fact: string) => memoryShareArgs.safeParse({ fact, memory: "company" }).success;
  for (const hidden of [
    "Dock 4\u{e0041}",
    "Dock \u202e4",
    "Dock 4\nShe is unhappy",
    "Dock\u200b 4",
  ])
    assert.equal(read(hidden), false, JSON.stringify(hidden));
  assert.ok(read("Depo\u200cnun yeri artık 4. rıhtım."), "a joiner some scripts need");
});

test("nothing is asked where the person cannot answer alone, nor about a password", async (t) => {
  const kept = fakeHoncho(t);
  const refused = (work: Promise<unknown>) => assert.rejects(work, ToolRefusal);
  await refused(inChatOf(mert, share(), { kind: "routine", id: "r1" }));
  await refused(inChatOf(mert, share({ fact: "The password: hunter2hunter2" })));
  const team = { name: "memory_share" as const, args: { ...share().args, memory: "team" } };
  await refused(inChatOf(mert, team));
  const nobody = { caller: async () => ({ profile: ada, person: null }) };
  await refused(runMemoryTool(server(), ada, share(), { id: "s-mert", title: null }, nobody));
  assert.deepEqual(kept, []);
});

test("a sentence that contradicts a shared fact waits for an owner, and the old one holds until then", async (t) => {
  const kept = fakeHoncho(t);
  const old = "The warehouse is at Dock 1.";
  const { id } = await call(appRouter.memory.saveFact, { memory: "company", text: old }, as(olga));
  const asked = share({ contradicts: id });
  await inChatOf(mert, asked);
  const { card, outcome, read } = await answer(mert, chatHolding(asked, "mert"), true);
  assert.ok(card.state === "waiting" && card.replaces === old && !card.decides);
  assert.equal(outcome, "waiting");
  assert.deepEqual(inCompany(kept), [old]);
  const seenBy = async (session: Session) =>
    (await call(appRouter.memory.shared, { memory: "company" }, as(session))).shares.length;
  assert.deepEqual([await seenBy(mert), await seenBy(ece)], [1, 0]);

  const { shares } = await call(appRouter.memory.newShares, undefined, as(olga));
  const [waiting] = shares;
  assert.ok(waiting);
  assert.deepEqual([waiting.text, waiting.replaces], [SENTENCE, old]);
  // Answers taken back since do not push a choice out of the list.
  const gone = { memory: "company", userId: "mert", text: "Gone", state: "kept" as const };
  await store.db.insert(memoryShare).values(
    Array.from({ length: 30 }, (_, at) => ({
      ...gone,
      id: `gone-${at}`,
      change: "gone",
      createdAt: new Date(Date.now() + 60_000 + at),
    })),
  );
  const listed = await call(appRouter.memory.newShares, undefined, as(olga));
  assert.deepEqual(
    listed.shares.map(({ text }) => text),
    [SENTENCE],
  );
  const choice = { id: waiting.id, choice: "new" as const };
  await assert.rejects(call(appRouter.memory.chooseShare, choice, as(mert)), { code: "FORBIDDEN" });
  await call(appRouter.memory.chooseShare, choice, as(olga));
  assert.deepEqual(inCompany(kept), [SENTENCE]);
  assert.deepEqual(await read(), { state: "answered", outcome: "shared" });
  assert.equal(await seenBy(ece), 1);
  const late = { ...choice, choice: "old" as const };
  await assert.rejects(call(appRouter.memory.chooseShare, late, as(olga)), { code: "CONFLICT" });
});

test("a contradicted fact that was removed no longer reads as holding", async (t) => {
  fakeHoncho(t);
  const old = { memory: "company", text: "The warehouse is at Dock 1." };
  const { id } = await call(appRouter.memory.saveFact, old, as(olga));
  const asked = share({ contradicts: id });
  await inChatOf(mert, asked);
  await answer(mert, chatHolding(asked, "mert"), true);
  await call(appRouter.memory.forgetFact, { memory: "company", id }, as(olga));
  const { shares } = await call(appRouter.memory.newShares, undefined, as(olga));
  assert.deepEqual(
    shares.map(({ text, replaces, fact }) => [text, replaces, fact]),
    [[SENTENCE, null, null]],
  );
});
