import assert from "node:assert/strict";
import { test } from "node:test";

import { Honcho, type Conclusion } from "./honcho.ts";
import { peerOf } from "./names.ts";
import { isHealthFact } from "./health.ts";
import { endKey, MemoryRefusal, MemoryService, type Behind, type CallSession } from "./service.ts";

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

test("a sentence is shared with the company or a team of the Bot's, and with nobody's own memory", async () => {
  const service = serviceOn(fakeHoncho([]).honcho);
  const ece = chat(of("ece"));
  assert.deepEqual(await service.shareTarget(BOT, ece, "company"), { kind: "company" });
  assert.deepEqual(await service.shareTarget(BOT, ece, "team"), TEAM);
  for (const name of ["own", "team:person:mert", "person:mert"])
    await assert.rejects(service.shareTarget(BOT, ece, name), MemoryRefusal);
  await assert.rejects(service.shareTarget(BOT, chat({ kind: "guest" }), "company"), MemoryRefusal);
});

test("a recall names the memory that did not answer, and says nothing when all did", async () => {
  const slow = new Honcho({ url: "http://honcho", key: "k" }, "w", {
    fetch: async () => new Response("", { status: 500 }),
  });
  const fake = fakeHoncho([[peerOf({ kind: "company" }), peerOf({ kind: "company" }), "Ships."]]);
  const recall = (local: Honcho) =>
    new MemoryService(
      { company: fake.honcho, private: local, linked: [] },
      { memoryBot: KEEPER, recallTokens: 1200, teamLearning: "nearest", several: true },
      async () => [],
      async () => ({ teams: [], below: [] }),
    ).recall(BOT, chat(of("ece")), "When do we ship?", null);
  const partly = await recall(slow);
  assert.match(partly.context, /"Ships\."/);
  assert.match(partly.context, /Part of memory \(.+\) did not answer in time/);
  assert.doesNotMatch((await recall(fake.honcho)).context, /did not answer/);
});

test("a recall says memory is silent only when it was asked and did not answer", async () => {
  const down = new Honcho({ url: "http://honcho", key: "k" }, "w", {
    fetch: async () => new Response("", { status: 500 }),
  });
  const memory = new MemoryService(
    { company: down, private: down, linked: [] },
    { memoryBot: KEEPER, recallTokens: 1200, teamLearning: "off", several: true },
    async () => [],
    async () => ({ teams: [], below: [] }),
  );
  const silent = async (query: string) =>
    (await memory.recall(BOT, chat(of("ece")), query, null)).silent;
  assert.equal(await silent("When do we ship?"), true);
  assert.equal(await silent("  "), null);
});

test("a fact whose last day has passed is neither recalled nor found, and one like it still is", async () => {
  const company = peerOf({ kind: "company" });
  const fake = fakeHoncho([
    [company, company, "Closed until 6 January."],
    [company, company, "Closed on Sundays."],
  ]);
  const memory = new MemoryService(
    { company: fake.honcho, private: fake.honcho, linked: [] },
    { memoryBot: KEEPER, recallTokens: 1200, teamLearning: "off", several: true },
    async () => [],
    async () => ({ teams: [], below: [] }),
    async () => new Set([endKey("company", "c1"), endKey("bot:other", "c2")]),
  );
  const { context: recalled } = await memory.recall(BOT, chat(of("ece")), "Are we closed?", null);
  assert.doesNotMatch(recalled, /6 January/);
  assert.match(recalled, /Closed on Sundays/);
  const found = await memory.search(BOT, chat(of("ece")), "closed", "company");
  assert.deepEqual(
    found.map((fact) => fact.id),
    ["c2"],
  );
});

test("a fact about health or an allergy is told by its words in both languages", () => {
  for (const text of ["Ayla is allergic to nuts.", "Mert'in fındık alerjisi var.", "İlaç saati 9."])
    assert.equal(isHealthFact(text), true, text);
  for (const text of ["Invoices go out on Fridays.", "Ofis 6 Ocak'a kadar kapalı."])
    assert.equal(isHealthFact(text), false, text);
});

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

test("what a person keeps about themselves reaches their own turns with any Bot alone", async () => {
  const fake = fakeHoncho([[peer("ece"), peer("ece"), SECRET]]);
  const memory = serviceOn(fake.honcho);
  const read = async (userId: string, title?: string) => {
    const session = chat(of(userId), title);
    const author = { id: `person:${userId}`, name: userId };
    return JSON.stringify([
      await memory.recall(BOT, session, "What do I like?", author),
      await memory.search(BOT, session, "likes", "all"),
    ]);
  };
  assert.match(await read("ece"), new RegExp(SECRET));
  assert.doesNotMatch(await read("mert"), new RegExp(SECRET));
  assert.doesNotMatch(await read("ece", ROOM), new RegExp(SECRET));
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
  assert.deepEqual(await memory.sessionsSince(KEEPER, review, new Date(0)), []);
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
  for (const behind of [of("olga", true), { kind: "work" }] satisfies Behind[])
    assert.deepEqual(await memory.writeTarget(BOT, chat(behind), "company"), { kind: "company" });
});

test("a turn nobody stands behind reaches the Bot's own memory and its group's alone", async () => {
  const fake = fakeHoncho([
    ["company", "company", "Rent is due Monday."],
    [peerOf(TEAM), peerOf(TEAM), "The team ships Fridays."],
    [bot, bot, "I write the reports."],
    [peerOf({ kind: "group", roomId: "r1" }), peerOf({ kind: "group", roomId: "r1" }), "Launch."],
  ]);
  const memory = serviceOn(fake.honcho, false);
  const read = async (behind: Behind | undefined, title?: string) => {
    const session = { id: "s1", title: title ?? "Bot Chat", behind };
    const found = await memory.search(BOT, session, "work", "all");
    const { context: recalled } = await memory.recall(BOT, session, "work", null);
    for (const { text } of found) assert.ok(recalled.includes(text), text);
    assert.equal(/Rent|ships/.test(recalled), found.length > 2);
    return [...new Set(found.map((fact) => (fact.source ? "linked" : fact.memory)))];
  };
  const own = `bot:${BOT}`;
  for (const behind of [{ kind: "nobody" }, { kind: "guest" }, undefined] as const) {
    assert.deepEqual(await read(behind), [own]);
    await assert.rejects(memory.search(BOT, chat(behind!), "work", "company"), MemoryRefusal);
    await assert.rejects(memory.search(BOT, chat(behind!), "work", "team"), MemoryRefusal);
    await assert.rejects(memory.sessionsSince(KEEPER, chat(behind!), new Date(0)), MemoryRefusal);
    await assert.rejects(memory.readSession(KEEPER, chat(behind!), "s2", 1), MemoryRefusal);
    // Honcho answers such a question from the one person's own conversations.
    for (const name of ["all", "own"])
      await assert.rejects(memory.ask(BOT, chat(behind!), "What was said?", name), /Nobody's/);
  }
  assert.ok(!fake.sent.some(({ path }) => path.endsWith("/chat")));
  assert.deepEqual(await read({ kind: "nobody" }, ROOM), [own, "group:r1"]);
  await assert.rejects(memory.writeTarget(BOT, chat({ kind: "nobody" }), "company"), /Nobody's/);

  // A topic several people read keeps what everybody at the company may know, and saves nothing.
  assert.deepEqual(await read({ kind: "shared" }), [own, `team:${TEAM.lead}`, "company"]);
  await assert.rejects(
    serviceOn(fake.honcho).writeTarget(BOT, chat({ kind: "shared" }), "company"),
    /Several people read/,
  );
});

test("a linked memory opens in an owner's own turn alone", async () => {
  const remote = fakeHoncho([]);
  const linkedCalls = async (behind: Behind, several: boolean) => {
    const local = fakeHoncho([]);
    const asked: string[] = [];
    const linked = Object.assign(Object.create(remote.honcho), {
      listPeers: async () => {
        asked.push("peers");
        return { items: [], total: 0, page: 1, pages: 1 };
      },
    }) as Honcho;
    const memory = new MemoryService(
      {
        company: local.honcho,
        private: local.honcho,
        linked: [{ id: "l1", label: "Other", honcho: linked }],
      },
      { memoryBot: KEEPER, recallTokens: 1200, teamLearning: "off", several },
      async () => [],
    );
    await memory.search(BOT, chat(behind), "work", "all");
    return asked.length;
  };
  for (const several of [true, false]) {
    assert.equal(await linkedCalls(of("olga", true), several), 1);
    for (const behind of [
      of("olga"),
      { kind: "work" },
      { kind: "shared" },
      { kind: "nobody" },
      { kind: "guest" },
    ] satisfies Behind[])
      assert.equal(await linkedCalls(behind, several), 0, behind.kind);
  }
});

test("a guest from a messaging app saves nothing and reads no conversation of the one person", async () => {
  const fake = fakeHoncho([]);
  const memory = serviceOn(fake.honcho, false);
  const guest = chat({ kind: "guest" }, "Telegram");
  for (const name of ["own", "team", "company"])
    await assert.rejects(memory.writeTarget(BOT, guest, name), /messaging app/);
  await assert.rejects(memory.ask(BOT, guest, "What did Olga say?", "own"), MemoryRefusal);
  await assert.rejects(memory.search(KEEPER, guest, "Olga", `bot:${BOT}`), MemoryRefusal);
  const queries = () => fake.sent.filter(({ path }) => path === "/conclusions/query").length;
  await memory.search(BOT, guest, "Olga", "all");
  assert.equal(queries(), 1, "the Bot's own memory and no other");
  await memory.ask(BOT, chat(of("olga", true)), "What did I say?", "own");
});

test("the review leaves out the conversations of guests", async () => {
  const listed = (session: string, guest: boolean) => ({
    session,
    guest,
    profile: BOT,
    title: null,
    lastActive: new Date(),
    messages: 1,
  });
  const honcho = new Honcho({ url: "http://honcho", key: "k" }, "w", {
    fetch: async (url: string | URL | Request) => {
      const peers = String(url).includes("/sessions/theirs/") ? ["guest-1a2b3c4d", bot] : [bot];
      const items = String(url).includes("/peers") ? peers.map((id) => ({ id })) : [];
      return Response.json({ items, total: items.length, page: 1, pages: 1 });
    },
  });
  const memory = new MemoryService(
    { company: honcho, private: honcho, linked: [] },
    { memoryBot: KEEPER, recallTokens: 1200, teamLearning: "off", several: false },
    async () => [listed("theirs", true), listed("ours", false)],
  );
  const review = chat({ kind: "review" });
  const since = await memory.sessionsSince(KEEPER, review, new Date(0));
  assert.deepEqual(
    since.map(({ session }) => session),
    ["ours"],
  );
  await assert.rejects(memory.readSession(KEEPER, review, "theirs", 1), /no account here/);
  await memory.readSession(KEEPER, review, "ours", 1);
});
