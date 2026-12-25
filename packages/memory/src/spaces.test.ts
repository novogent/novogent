import assert from "node:assert/strict";
import { test } from "node:test";

import { Honcho, type Conclusion } from "./honcho.ts";
import { peerOf } from "./names.ts";
import { MemoryRefusal, MemoryService } from "./service.ts";

/** A Honcho workspace fake with its own stored conclusions and peer list. */
function fakeSpace(workspace: string, peers: string[] = []) {
  const stored: Conclusion[] = [];
  const calls: string[] = [];
  let made = 0;
  const fetchImpl = async (url: string | URL | Request, init?: RequestInit) => {
    const text = String(url);
    const match = /\/v3\/workspaces\/([^/]+)(.*)$/.exec(text);
    const path = (match?.[2] ?? "").split("?")[0]!;
    const method = init?.method ?? "GET";
    calls.push(`${method} ${path}`);
    const json = (value: unknown) => Response.json(value);
    const body = (init?.body ? JSON.parse(String(init.body)) : {}) as {
      conclusions?: Omit<Conclusion, "id" | "level" | "created_at">[];
      filters?: { observer_id?: string; observed_id?: string };
    };
    if (method === "POST" && path === "/peers") return new Response(null, { status: 204 });
    if (method === "POST" && path === "/peers/list")
      return json({
        items: peers.map((id) => ({ id })),
        total: peers.length,
        page: 1,
        pages: 1,
      });
    if (method === "POST" && path === "/conclusions/query") {
      const observer = body.filters?.observer_id;
      const observed = body.filters?.observed_id;
      return json(
        stored.filter((fact) => fact.observer_id === observer && fact.observed_id === observed),
      );
    }
    if (method === "POST" && path === "/conclusions/list")
      return json({ items: stored, total: stored.length, page: 1, pages: 1 });
    if (method === "POST" && path === "/conclusions") {
      const created = (body.conclusions ?? []).map((fact) => ({
        ...fact,
        id: `${workspace}-${++made}`,
        level: "explicit",
        created_at: "2026-12-16T00:00:00Z",
      }));
      stored.push(...created);
      return json(created);
    }
    if (method === "GET" && path.startsWith("/conclusions/")) {
      const id = decodeURIComponent(path.slice("/conclusions/".length));
      const found = stored.find((fact) => fact.id === id);
      return found ? json(found) : new Response("no", { status: 404 });
    }
    if (method === "DELETE" && path.startsWith("/conclusions/")) {
      const id = decodeURIComponent(path.slice("/conclusions/".length));
      const index = stored.findIndex((fact) => fact.id === id);
      if (index < 0) return new Response("no", { status: 404 });
      stored.splice(index, 1);
      return new Response(null, { status: 204 });
    }
    return new Response(null, { status: 204 });
  };
  return {
    stored,
    calls,
    honcho: new Honcho({ url: "http://honcho", key: "k" }, workspace, { fetch: fetchImpl }),
  };
}

const ADA = `b~${"a".repeat(32)}`;
const REMOTE = `b~${"b".repeat(32)}`;
const KEEPER = `b~${"c".repeat(32)}`;
const policy = {
  memoryBot: KEEPER,
  recallTokens: 1200,
  teamLearning: "off",
  several: false,
} as const;
const session = {
  id: "s1",
  title: "Bot Chat",
  behind: { kind: "person", userId: "u1", owner: true },
} as const;

function service(
  company: Honcho,
  priv: Honcho,
  linked: { id: string; label: string; honcho: Honcho }[] = [],
) {
  return new MemoryService(
    { company, private: priv, linked },
    policy,
    async () => [],
    async () => ({ teams: [], below: [] }),
  );
}

test("company memory goes to the shared workspace and other memories stay private", async () => {
  const shared = fakeSpace("company-ws");
  const local = fakeSpace("private-ws");
  const memory = service(shared.honcho, local.honcho);

  await memory.save({ kind: "company" }, "Ships from Izmir.");
  await memory.save({ kind: "bot", profile: ADA }, "Ada keeps Monday notes.");

  assert.deepEqual(
    shared.stored.map((fact) => [fact.observer_id, fact.content]),
    [["company", "Ships from Izmir."]],
  );
  assert.deepEqual(
    local.stored.map((fact) => [fact.observer_id, fact.content]),
    [[peerOf({ kind: "bot", profile: ADA }), "Ada keeps Monday notes."]],
  );
  const found = await memory.search(ADA, session, "notes", "all");
  assert.deepEqual(found.map((fact) => [fact.memory, fact.source]).sort(), [
    [`bot:${ADA}`, null],
    ["company", null],
  ]);
});

test("a linked workspace is read across its peers and never changed", async () => {
  const shared = fakeSpace("company-ws");
  const local = fakeSpace("private-ws");
  const remotePeer = peerOf({ kind: "bot", profile: REMOTE });
  const remote = fakeSpace("remote-ws", [remotePeer, "guest-abc"]);
  remote.stored.push({
    id: "remote-fact",
    content: "Remote Bot handles invoices.",
    observer_id: remotePeer,
    observed_id: remotePeer,
    level: "explicit",
    created_at: "2026-12-16T00:00:00Z",
  });
  const memory = service(shared.honcho, local.honcho, [
    { id: "l1", label: "Staff laptop", honcho: remote.honcho },
  ]);

  const found = await memory.search(ADA, session, "invoices", "all");
  const linked = found.find((fact) => fact.id === "remote-fact");
  assert.equal(linked?.source, "Staff laptop");
  assert.equal(linked?.memory, `bot:${REMOTE}`);
  const recalled = await memory.recall(ADA, session, "invoices", null);
  assert.ok(
    recalled.context.includes(
      `Staff laptop (bot:${REMOTE}):\n- "Remote Bot handles invoices." [remote-fact]`,
    ),
  );
  assert.equal(
    recalled.used.some(({ id }) => id === "remote-fact"),
    false,
    "nobody corrects another computer's fact from here",
  );

  await assert.rejects(
    memory.update(null, { id: null }, "remote-fact", "Changed remotely."),
    MemoryRefusal,
  );
  await memory.removeFact("remote-fact");
  assert.deepEqual(
    remote.stored.map((fact) => fact.id),
    ["remote-fact"],
  );

  const listed = await memory.listLinked("l1", 1, 30);
  assert.deepEqual(
    listed.facts.map((fact) => [fact.id, fact.memory, fact.source]),
    [["remote-fact", `bot:${REMOTE}`, "Staff laptop"]],
  );
  assert.equal((await memory.searchLinked("l1", "invoices"))[0]?.source, "Staff laptop");
  await assert.rejects(memory.listLinked("missing", 1, 30), MemoryRefusal);
});

test("a company fact is found in the shared workspace and a private fact in the local one", async () => {
  const shared = fakeSpace("company-ws");
  const local = fakeSpace("private-ws");
  const memory = service(shared.honcho, local.honcho);

  const company = await memory.save({ kind: "company" }, "Company ships from Izmir.");
  const bot = await memory.save({ kind: "bot", profile: ADA }, "Ada drafts reports.");

  assert.deepEqual((await memory.factMemory(company.id))?.ref, { kind: "company" });
  assert.deepEqual((await memory.factMemory(bot.id))?.ref, { kind: "bot", profile: ADA });

  await memory.update(null, { id: null }, company.id, "Company ships from Ankara.");
  assert.deepEqual(
    shared.stored.map((fact) => fact.content),
    ["Company ships from Ankara."],
  );
  await memory.forget(null, { id: null }, bot.id);
  assert.equal(local.stored.length, 0);
  assert.equal(shared.stored.length, 1);
});
