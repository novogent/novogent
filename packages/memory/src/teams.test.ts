import assert from "node:assert/strict";
import { test } from "node:test";

import { Honcho, type Conclusion } from "./honcho.ts";
import { parseMemoryKey, peerOf, refOfPeer } from "./names.ts";
import { KEEPER_STEPS } from "./keeper.ts";
import { formatCards } from "./recall.ts";
import {
  MemoryRefusal,
  MemoryService,
  type BotPlace,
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

/** Cem reports to Ada, a Bot, who reports to Deniz, a person; Bora's team is under Cem. */
const places: Record<string, BotPlace> = {
  cem: {
    teams: [
      { lead: "bot:cem", name: "@cem" },
      { lead: "bot:ada", name: "@ada" },
      { lead: "person:u1", name: "Deniz" },
    ],
    below: [{ lead: "bot:bora", name: "@bora" }],
  },
  solo: { teams: [], below: [] },
};

const service = (honcho: Honcho, linked: LinkedMemorySpace[] = []) =>
  new MemoryService(
    { company: honcho, private: honcho, linked },
    { memoryBot: "keeper", recallTokens: 1200, teamLearning: "nearest" },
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
  const session = { id: "s1", title: "Bot Chat" };

  assert.deepEqual(await memory.writeTarget("cem", session, "team"), {
    kind: "team",
    lead: "bot:cem",
  });
  assert.deepEqual(await memory.writeTarget("cem", session, "team:person:u1"), {
    kind: "team",
    lead: "person:u1",
  });
  assert.deepEqual(await memory.readTargets("cem", session, "below"), [
    { kind: "team", lead: "bot:bora" },
  ]);
  await assert.rejects(
    memory.writeTarget("cem", session, "team:bot:bora"),
    /read the teams under you/,
  );
  await assert.rejects(
    memory.writeTarget("cem", session, "team:bot:zed"),
    (error: unknown) =>
      error instanceof MemoryRefusal &&
      /team:bot:ada \(the team @ada leads\), team:person:u1 \(the team Deniz leads\)/.test(
        error.message,
      ),
  );
  await assert.rejects(memory.writeTarget("solo", session, "team"), /in no team/);
  assert.deepEqual(await memory.writeTarget("keeper", session, "team:bot:zed"), {
    kind: "team",
    lead: "bot:zed",
  });
});

test("recall reads each team nearest first, with its key, and what the team learned of the writer", async () => {
  const cem = peerOf({ kind: "team", lead: "bot:cem" });
  const ada = peerOf({ kind: "team", lead: "bot:ada" });
  const fake = fakeHoncho([
    fact("t1", ada, "Invoices go out on Fridays."),
    fact("t2", cem, "Deniz prefers short reports.", "person-u2"),
  ]);
  const text = await service(fake.honcho).recall(
    "cem",
    { id: "s1", title: "Bot Chat" },
    "When do invoices go out?",
    { id: "person:u2", name: "Ece" },
  );
  assert.match(
    text,
    /The team @ada leads \(team:bot:ada\):\n- Invoices go out on Fridays\. \[t1\]/,
  );
  assert.match(text, /What the team you lead learned about Ece:\n- Deniz prefers short reports\./);
});

test("a hand-over moves a team's facts, its own and what it learned of others, and records each move", async () => {
  const old = peerOf({ kind: "team", lead: "bot:ada" });
  const fake = fakeHoncho([
    fact("a1", old, "Ships from Izmir."),
    fact("a2", old, "Likes tea.", "person-u2"),
  ]);
  const writes: MemoryWrite[] = [];

  const moved = await service(fake.honcho).moveTeam("bot:ada", "bot:bora", async (each) => {
    writes.push(...each);
  });

  assert.deepEqual(moved, { moved: 2, left: 0 });
  const next = peerOf({ kind: "team", lead: "bot:bora" });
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
      ["team:bot:ada", "a1", null],
      ["team:bot:bora", null, "new1"],
      ["team:bot:ada", "a2", null],
      ["team:bot:bora", null, "new2"],
    ],
  );
});

test("a hand-over that cannot forget the old facts keeps them there and makes no copy", async () => {
  const old = peerOf({ kind: "team", lead: "bot:ada" });
  const fake = fakeHoncho([fact("a1", old, "Ships from Izmir.")], true);
  const moved = await service(fake.honcho).moveTeam("bot:ada", "bot:bora", async () => {});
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
  assert.match(text, /The company:\n- Sells ceramics\./);
});

test("a group learns from each member's copy of the room, and a member recalls what it learned of the writer", async () => {
  const group = peerOf({ kind: "group", roomId: "r1" });
  const fake = fakeHoncho([fact("g1", group, "Ece wants totals in euros.", "person-u2")]);
  const memory = service(fake.honcho);
  const room = { id: "s9", title: "Group: r1" };
  const ece = { id: "person:u2", name: "Ece" };

  await memory.syncTurn({
    profile: "solo",
    session: room,
    author: ece,
    user: "Hi",
    assistant: "Hello",
  });
  const text = await memory.recall("solo", room, "What currency?", ece);

  const [made] = fake.sessions;
  assert.deepEqual(made?.peers?.[group], { observe_me: false, observe_others: true });
  assert.equal(made?.scopes, undefined, "no scope: leaving one deletes what it learned");
  assert.match(text, /What this group learned about Ece:\n- Ece wants totals in euros\. \[g1\]/);
  const own = await memory.recall("solo", { id: "s1", title: "Bot Chat" }, "What currency?", ece);
  assert.doesNotMatch(own, /this group/);
});

test("the memory Bot starts each session with the steps of this version, and other Bots never do", async () => {
  const fake = fakeHoncho();
  const memory = service(fake.honcho);
  const keeper = await memory.cards("keeper", { id: "s1", title: "Bot Chat" });
  assert.equal(keeper, KEEPER_STEPS);
  assert.match(keeper, /team:<lead>/);
  assert.deepEqual(fake.calls, [], "the memory Bot's start waits on no Honcho call");
  const other = await memory.cards("cem", { id: "s2", title: "Bot Chat" });
  assert.doesNotMatch(other, /How you keep the company's memory/);
});
