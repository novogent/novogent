import assert from "node:assert/strict";
import { test } from "node:test";

import { Honcho, type Conclusion } from "./honcho.ts";
import { parseMemoryKey, peerOf, refOfPeer } from "./names.ts";
import { KEEPER_STEPS } from "./keeper.ts";
import { formatCards } from "./recall.ts";
import {
  MemoryRefusal,
  MemoryService,
  type Behind,
  type BotPlace,
  type CallSession,
  type LinkedMemorySpace,
  type MemoryWrite,
} from "./service.ts";

/** A Honcho that keeps conclusions in a list and answers the calls the service makes. */
type Sent = {
  filters: { observer_id: string; observed_id?: string };
  conclusions: Conclusion[];
  peers: Record<string, { observe_me: boolean; observe_others: boolean }>;
  scopes?: string[];
};

function fakeHoncho(stored: Conclusion[] = [], failDelete = false) {
  const calls: string[] = [];
  const sessions: Partial<Sent>[] = [];
  let made = 0;
  const run = async (url: string | URL | Request, init?: RequestInit) => {
    const path = String(url).replace(/^.*\/v3\/workspaces\/[^/]+/, "");
    const method = init?.method ?? "GET";
    const body = (init?.body ? JSON.parse(String(init.body)) : {}) as Sent;
    calls.push(`${method} ${path.split("?")[0]}`);
    const json = (value: unknown) => Response.json(value);
    if (method === "POST" && path === "/sessions") sessions.push(body);
    if (method === "GET" && /^\/sessions\/[^/]+\/peers/.test(path))
      return json({ items: [], total: 0, page: 1, pages: 1 });
    if (method === "POST" && path === "/conclusions/query") {
      const { observer_id: observer, observed_id: observed } = body.filters;
      return json(stored.filter((c) => c.observer_id === observer && c.observed_id === observed));
    }
    if (method === "POST" && path.startsWith("/conclusions/list")) {
      const found = stored.filter((c) => c.observer_id === body.filters.observer_id);
      return json({ items: found.slice(0, 100), total: found.length, page: 1, pages: 1 });
    }
    if (method === "POST" && path === "/conclusions") {
      const created = body.conclusions.map((c) => ({
        ...c,
        id: `new${++made}`,
        level: "explicit",
        created_at: "2026-12-13T00:00:00Z",
      }));
      stored.push(...created);
      return json(created);
    }
    if (method === "DELETE" && path.startsWith("/conclusions/")) {
      const id = decodeURIComponent(path.slice("/conclusions/".length));
      if (failDelete && !id.startsWith("new")) return new Response("no", { status: 503 });
      stored.splice(
        stored.findIndex((c) => c.id === id),
        1,
      );
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 204 });
  };
  return {
    calls,
    sessions,
    stored,
    honcho: new Honcho({ url: "http://honcho", key: "k" }, "w", { fetch: run }),
  };
}

const fact = (id: string, observer: string, content: string, observed = observer): Conclusion => ({
  id,
  content,
  observer_id: observer,
  observed_id: observed,
  level: "explicit",
  created_at: "2026-12-01T00:00:00Z",
});

const ADA = `b~${"a".repeat(32)}`;
const BORA = `b~${"b".repeat(32)}`;
const CEM = `b~${"c".repeat(32)}`;
const KEEPER = `b~${"d".repeat(32)}`;
const SOLO = `b~${"e".repeat(32)}`;
const ZED = `b~${"f".repeat(32)}`;
const DENIZ: Behind = { kind: "person", userId: "u1", owner: true };

/** Cem reports to Ada, a Bot, who reports to Deniz, a person; Bora's team is under Cem. */
const places: Record<string, BotPlace> = {
  [CEM]: {
    teams: [
      { lead: `bot:${CEM}`, name: "@cem" },
      { lead: `bot:${ADA}`, name: "@ada" },
      { lead: "person:u1", name: "Deniz" },
    ],
    below: [{ lead: `bot:${BORA}`, name: "@bora" }],
  },
  [SOLO]: { teams: [], below: [] },
};

const service = (honcho: Honcho, linked: LinkedMemorySpace[] = []) =>
  new MemoryService(
    { company: honcho, private: honcho, linked },
    { memoryBot: KEEPER, recallTokens: 1200, teamLearning: "nearest", several: false },
    async () => [],
    async (profile) => places[profile] ?? { teams: [], below: [] },
  );

test("a team's memory is named by its lead and reads back as the same team", () => {
  const ref = { kind: "team", lead: "person:u_1" } as const;
  assert.deepEqual(parseMemoryKey("team:person:u_1"), ref);
  assert.match(peerOf(ref), /^team-[A-Za-z0-9_-]+$/);
  assert.deepEqual(refOfPeer(peerOf(ref)), ref);
  assert.equal(parseMemoryKey("team:ada"), null);
  assert.equal(parseMemoryKey("team:bot:../x"), null);
});

test("a Bot writes its own teams, reads the teams under it, and is told which memories are its own", async () => {
  const memory = service(fakeHoncho().honcho);
  const session: CallSession = { id: "s1", title: "Bot Chat", behind: DENIZ };

  assert.deepEqual(await memory.writeTarget(CEM, session, "team"), {
    kind: "team",
    lead: `bot:${CEM}`,
  });
  assert.deepEqual(await memory.writeTarget(CEM, session, "team:person:u1"), {
    kind: "team",
    lead: "person:u1",
  });
  assert.deepEqual(await memory.readTargets(CEM, session, "below"), [
    { kind: "team", lead: `bot:${BORA}` },
  ]);
  await assert.rejects(
    memory.writeTarget(CEM, session, `team:bot:${BORA}`),
    /read the teams under you/,
  );
  await assert.rejects(
    memory.writeTarget(CEM, session, `team:bot:${ZED}`),
    (error: unknown) =>
      error instanceof MemoryRefusal &&
      error.message.includes(
        `team:bot:${ADA} (the team @ada leads), team:person:u1 (the team Deniz leads)`,
      ),
  );
  await assert.rejects(memory.writeTarget(SOLO, session, "team"), /in no team/);
  assert.deepEqual(await memory.writeTarget(KEEPER, session, `team:bot:${ZED}`), {
    kind: "team",
    lead: `bot:${ZED}`,
  });
});

test("recall reads each team nearest first, with its key, and what the team learned of the writer", async () => {
  const cem = peerOf({ kind: "team", lead: `bot:${CEM}` });
  const ada = peerOf({ kind: "team", lead: `bot:${ADA}` });
  const fake = fakeHoncho([
    fact("t1", ada, "Invoices go out on Fridays."),
    fact("t2", cem, "Deniz prefers short reports.", "person-u2"),
  ]);
  const { context: text, used } = await service(fake.honcho).recall(
    CEM,
    { id: "s1", title: "Bot Chat", behind: DENIZ },
    "When do invoices go out?",
    { id: "person:u2", name: "Ece" },
  );
  assert.ok(
    text.includes(`The team @ada leads (team:bot:${ADA}):\n- "Invoices go out on Fridays." [t1]`),
  );
  assert.match(text, /What the team you lead learned about Ece:\n- "Deniz prefers short reports\./);
  assert.deepEqual(
    used.find(({ id }) => id === "t2"),
    { id: "t2", memory: `team:bot:${CEM}`, observed: "person-u2" },
  );
});

test("a hand-over moves a team's facts, its own and what it learned of others, and records each move", async () => {
  const old = peerOf({ kind: "team", lead: `bot:${ADA}` });
  const fake = fakeHoncho([
    fact("a1", old, "Ships from Izmir."),
    fact("a2", old, "Likes tea.", "person-u2"),
  ]);
  const writes: MemoryWrite[] = [];

  const moved = await service(fake.honcho).moveTeam(`bot:${ADA}`, `bot:${BORA}`, async (each) => {
    writes.push(...each);
  });

  assert.deepEqual(moved, { moved: 2, left: 0 });
  const next = peerOf({ kind: "team", lead: `bot:${BORA}` });
  assert.deepEqual(
    fake.stored.map((c) => [c.observer_id, c.observed_id, c.content]),
    [
      [next, next, "Ships from Izmir."],
      [next, "person-u2", "Likes tea."],
    ],
  );
  assert.deepEqual(
    writes.map((write) => [write.memory, write.before?.id ?? null, write.after?.id ?? null]),
    [
      [`team:bot:${ADA}`, "a1", null],
      [`team:bot:${BORA}`, null, "new1"],
      [`team:bot:${ADA}`, "a2", null],
      [`team:bot:${BORA}`, null, "new2"],
    ],
  );
});

test("a hand-over that cannot forget the old facts keeps them there and makes no copy", async () => {
  const old = peerOf({ kind: "team", lead: `bot:${ADA}` });
  const fake = fakeHoncho([fact("a1", old, "Ships from Izmir.")], true);
  const moved = await service(fake.honcho).moveTeam(`bot:${ADA}`, `bot:${BORA}`, async () => {});
  assert.equal(moved.moved, 0);
  assert.ok(moved.left > 0);
  assert.deepEqual(
    fake.stored.map((c) => c.id),
    ["a1"],
  );
});

test("cards take a line from each memory in turn, so a far one still shows", () => {
  const long = Array.from(
    { length: 40 },
    (_, i) => `A long line about the team's own work number ${i}.`,
  );
  const text = formatCards(
    [
      { title: "The team you lead", lines: long },
      { title: "The company", lines: ["Sells ceramics."] },
    ],
    400,
  );
  assert.ok(text.length <= 400);
  assert.match(text, /The company:\n- "Sells ceramics\."/);
});

test("a group learns from each member's copy of the room, and a member recalls what it learned of the writer", async () => {
  const group = peerOf({ kind: "group", roomId: "r1" });
  const fake = fakeHoncho([fact("g1", group, "Ece wants totals in euros.", "person-u2")]);
  const memory = service(fake.honcho);
  const room = { id: "s9", title: "Group: r1" };
  const ece = { id: "person:u2", name: "Ece" };

  await memory.syncTurn({
    profile: SOLO,
    session: room,
    author: ece,
    user: "Hi",
    assistant: "Hello",
  });
  const { context: text } = await memory.recall(SOLO, room, "What currency?", ece);

  const [made] = fake.sessions;
  assert.deepEqual(made?.peers?.[group], { observe_me: false, observe_others: true });
  assert.equal(made?.scopes, undefined, "no scope: leaving one deletes what it learned");
  assert.match(text, /What this group learned about Ece:\n- "Ece wants totals in euros\." \[g1\]/);
  const alone = { id: "s1", title: "Bot Chat" };
  const own = await memory.recall(SOLO, alone, "What currency?", ece);
  assert.doesNotMatch(own.context, /this group/);
});

test("the memory Bot starts each session with the steps of this version, and other Bots never do", async () => {
  const fake = fakeHoncho();
  const memory = service(fake.honcho);
  const keeper = await memory.cards(KEEPER, { id: "s1", title: "Bot Chat" });
  assert.equal(keeper, KEEPER_STEPS);
  assert.match(keeper, /team:<lead>/);
  assert.deepEqual(fake.calls, [], "the memory Bot's start waits on no Honcho call");
  const other = await memory.cards(CEM, { id: "s2", title: "Bot Chat" });
  assert.doesNotMatch(other, /How you keep the company's memory/);
});

test("memories named by profile are copied under the Bot IDs once, and the old ones stay", async () => {
  const fake = fakeHoncho([
    fact("1", "bot-ada", "Ada writes short mails"),
    fact("2", "bot-ada", "Deniz likes tables", "person-deniz"),
    fact("3", "team-bot_cada", "The team ships on Friday"),
    fact("4", "bot-ada", "Bora checks numbers", "bot-bora"),
    fact("5", "person-deniz", "Deniz lives by the sea"),
  ]);
  const ids = new Map([
    ["ada", ADA],
    ["bora", BORA],
  ]);
  await service(fake.honcho).copyFromProfiles(ids);
  await service(fake.honcho).copyFromProfiles(ids);
  const now = fake.stored
    .filter((each) => each.id.startsWith("new"))
    .map((each) => [each.observer_id, each.observed_id, each.content]);
  const ada = peerOf({ kind: "bot", profile: ADA });
  const team = peerOf({ kind: "team", lead: `bot:${ADA}` });
  assert.deepEqual(
    now.sort(),
    [
      [ada, ada, "Ada writes short mails"],
      [ada, peerOf({ kind: "bot", profile: BORA }), "Bora checks numbers"],
      [ada, "person-deniz", "Deniz likes tables"],
      [team, team, "The team ships on Friday"],
    ].sort(),
  );
  assert.equal(fake.stored.length, 9);
});
