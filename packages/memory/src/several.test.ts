import assert from "node:assert/strict";
import { test } from "node:test";

import { Honcho, type Conclusion } from "./honcho.ts";
import { peerOf } from "./names.ts";
import { MemoryRefusal, MemoryService, type Behind, type CallSession } from "./service.ts";

// Several people have accounts: what Ece told a Bot must not reach Mert, whichever way he asks.

const BOT = `b~${"a".repeat(32)}`;
const KEEPER = `b~${"d".repeat(32)}`;
const TEAM = { kind: "team", lead: "person:olga" } as const;
const SECRET = "marker-ece-7f31";
const peer = (userId: string) => peerOf({ kind: "person", userId });

/** Enough of Honcho to hold facts and to say what it was asked. */
function fakeHoncho(facts: [observer: string, observed: string, content: string][]) {
  let made = 0;
  const conclusion = (observer_id: string, observed_id: string, content: string): Conclusion => ({
    id: `c${++made}`,
    content,
    observer_id,
    observed_id,
    level: "explicit",
    created_at: "2026-12-01T00:00:00Z",
  });
  const stored = facts.map((each) => conclusion(...each));
  const sent: { path: string; body: any }[] = [];
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url)
      .replace(/^.*\/v3\/workspaces\/[^/]+/, "")
      .split("?")[0]!;
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (init?.method !== "GET") sent.push({ path, body });
    if (path === "/conclusions/query")
      return Response.json(
        stored.filter(
          (each) =>
            each.observer_id === body.filters.observer_id &&
            each.observed_id === body.filters.observed_id,
        ),
      );
    if (path === "/conclusions" && init?.method === "POST") {
      const created = body.conclusions.map((each: Conclusion) =>
        conclusion(each.observer_id, each.observed_id, each.content),
      );
      stored.push(...created);
      return Response.json(created);
    }
    if (path.startsWith("/conclusions/") && init?.method === "GET") {
      const found = stored.find((each) => path.endsWith(each.id));
      return found ? Response.json(found) : new Response("no", { status: 404 });
    }
    if (path.endsWith("/chat")) return Response.json({ content: "An answer." });
    return Response.json({ items: [], total: 0, page: 1, pages: 1 });
  };
  return { sent, stored, honcho: new Honcho({ url: "http://honcho", key: "k" }, "w", { fetch }) };
}

const serviceOn = (honcho: Honcho, several = true) =>
  new MemoryService(
    { company: honcho, private: honcho, linked: [{ id: "l1", label: "Other", honcho }] },
    { memoryBot: KEEPER, recallTokens: 1200, teamLearning: "nearest", several },
    async () => [],
    async () => ({ teams: [{ lead: TEAM.lead, name: "Olga" }], below: [] }),
  );

const chat = (behind: Behind, title = "Bot Chat"): CallSession => ({ id: "s1", title, behind });
const of = (userId: string, owner = false): Behind => ({ kind: "person", userId, owner });
const ROOM = "Group: r1";
const bot = peerOf({ kind: "bot", profile: BOT });

test("what a person told a Bot comes back to them and to nobody else", async () => {
  const fake = fakeHoncho([[peerOf(TEAM), peer("ece"), `${SECRET} heard by the team`]]);
  const memory = serviceOn(fake.honcho);
  const own = await memory.writeTarget(BOT, chat(of("ece")), "own");
  await memory.save(own, SECRET, chat(of("ece")));
  assert.equal(fake.stored.at(-1)?.observed_id, peer("ece"));

  const read = async (behind: Behind, writer: string | null, title?: string) => {
    const session = chat(behind, title);
    const author = writer ? { id: `person:${writer}`, name: writer } : null;
    return JSON.stringify([
      await memory.recall(BOT, session, "What about the job?", author),
      await memory.search(BOT, session, "job", "all"),
      await memory.cards(BOT, session),
    ]);
  };
  assert.match(await read(of("ece"), "ece"), new RegExp(SECRET));
  assert.doesNotMatch(await read(of("mert"), "mert"), new RegExp(SECRET));
  assert.doesNotMatch(await read(of("olga", true), "olga"), new RegExp(SECRET));
  assert.doesNotMatch(await read({ kind: "nobody" }, null), new RegExp(SECRET));
  // Ece writes in a group, where Mert reads the reply.
  assert.doesNotMatch(await read(of("ece"), "ece", ROOM), new RegExp(SECRET));
});

test("no turn moves a private conversation into a memory others read", async () => {
  const memory = serviceOn(fakeHoncho([]).honcho);
  const refused = (session: CallSession, name: string) =>
    assert.rejects(memory.writeTarget(BOT, session, name), MemoryRefusal);
  await refused(chat(of("ece")), "company");
  await refused(chat(of("ece")), "team");
  await refused(chat({ kind: "nobody" }), "own");
  await refused(chat(of("ece"), ROOM), "own");
  assert.deepEqual(await memory.writeTarget(BOT, chat(of("ece"), ROOM), "group"), {
    kind: "group",
    roomId: "r1",
  });
  assert.deepEqual(await memory.writeTarget(BOT, chat({ kind: "work" }), "team"), TEAM);
});

test("a person changes only what is about them, and asks only over their own chat", async () => {
  const fake = fakeHoncho([[bot, peer("ece"), SECRET]]);
  const memory = serviceOn(fake.honcho);
  await assert.rejects(memory.update(BOT, chat(of("mert")), "c1", "Changed"), MemoryRefusal);
  await assert.rejects(memory.ask(BOT, chat(of("mert")), "Who leaves?", "team"), MemoryRefusal);
  await memory.ask(BOT, chat(of("mert")), "Who leaves?", "own");
  const { body } = fake.sent.find(({ path }) => path.endsWith("/chat"))!;
  assert.equal(body.target, peer("mert"));
  assert.ok(body.session_id, "an answer without a session reads everyone's messages");
  assert.equal(memory.opens("olga", peer("ece")), false);
  assert.equal(memory.opens("ece", peer("ece")), true);
});

test("the memory Bot reaches shared memories in its own review only, and no conversation", async () => {
  const memory = serviceOn(fakeHoncho([[bot, bot, "Ships on Fridays."]]).honcho);
  const other = `bot:${BOT}`;
  const review = chat({ kind: "review" });
  assert.equal((await memory.search(KEEPER, review, "ships", other)).length, 1);
  await assert.rejects(memory.search(KEEPER, review, "ece", "person:ece"), MemoryRefusal);
  await assert.rejects(memory.search(KEEPER, chat(of("mert")), "ships", other), MemoryRefusal);
  await assert.rejects(memory.search(KEEPER, chat({ kind: "nobody" }), "x", other), MemoryRefusal);
  assert.deepEqual(await memory.sessionsSince(KEEPER, new Date(0)), []);
});

test("another Bot's message teaches nobody, and no turn teaches about the Bot itself", async () => {
  const fake = fakeHoncho([]);
  const memory = serviceOn(fake.honcho);
  const turn = { profile: BOT, session: chat(of("ece")), user: "Hi", assistant: "Hello" };
  await memory.syncTurn({ ...turn, author: { id: `bot:${KEEPER}`, is_bot: true } });
  assert.equal(fake.sent.length, 0);
  await memory.syncTurn({ ...turn, author: { id: "person:ece", name: "Ece" } });
  const session = fake.sent.find(({ path }) => path === "/sessions");
  assert.equal(session?.body.peers[bot].observe_me, false);
});

test("one person alone keeps a memory every conversation of theirs writes to", async () => {
  const memory = serviceOn(fakeHoncho([]).honcho, false);
  assert.deepEqual(await memory.writeTarget(BOT, chat(of("olga", true)), "company"), {
    kind: "company",
  });
});
