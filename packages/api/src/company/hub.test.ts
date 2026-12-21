import assert from "node:assert/strict";
import { test } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { answerCard, CardMoved, CardNotFound, readBoard } from "./hub";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";

// A stand-in for Hermes's Kanban routes (plugins/kanban/dashboard/plugin_api.py): the board's
// columns, one card with its events, the active workers, a comment and a status change.

interface Card {
  id: string;
  title: string;
  assignee: string | null;
  status: string;
  block_kind: string | null;
  created_at: number;
}

function board(cards: Card[], events: Record<string, unknown[]> = {}) {
  const requests: { method: string; path: string; body?: unknown }[] = [];
  const api = {
    async request<T>(
      method: string,
      path: string,
      request: { body?: unknown; schema: z.ZodType<T> },
    ): Promise<T> {
      requests.push({ method, path, body: request.body });
      if (path === "/api/plugins/kanban/board")
        return request.schema.parse({ columns: [{ name: "all", tasks: cards }] });
      if (path === "/api/plugins/kanban/workers/active")
        return request.schema.parse({
          workers: [
            {
              task_id: "t-run",
              task_title: "Write the pages",
              task_assignee: "bora",
              profile: "bora",
              started_at: 1_800_000_000,
            },
          ],
        });
      const id = /\/tasks\/([\w-]+)/.exec(path)?.[1] ?? "";
      const card = cards.find((each) => each.id === id);
      if (path.endsWith("/comments")) return request.schema.parse({ ok: true });
      if (method === "PATCH" && card) {
        card.status = z.object({ status: z.string() }).parse(request.body).status;
        card.block_kind = null;
      }
      return request.schema.parse({ task: card ?? null, events: events[id] ?? [] });
    },
  };
  return { api, requests };
}

const card = (
  id: string,
  status: string,
  kind: string | null,
  assignee: string | null = "ada",
) => ({
  id,
  title: `Card ${id}`,
  assignee,
  status,
  block_kind: kind,
  created_at: 1_800_000_000,
});

test("the board names every blocked card with its kind and the reason of its latest block, and the work under way", async (t) => {
  const { api } = board(
    [
      card("t-ask", "blocked", "needs_input"),
      card("t-wall", "blocked", "capability", null),
      card("t-flaky", "blocked", "transient"),
      card("t-stop", "blocked", null),
      card("t-ready", "ready", null),
    ],
    {
      "t-ask": [
        { kind: "blocked", payload: { reason: "Old question?" }, created_at: 1_800_000_100 },
        { kind: "unblocked", payload: null, created_at: 1_800_000_200 },
        { kind: "blocked", payload: { reason: "  Which cover?  " }, created_at: 1_800_000_300 },
      ],
      "t-wall": [{ kind: "created", payload: null, created_at: 1_800_000_000 }],
    },
  );
  const store = createTestDatabase();
  t.after(() => store.close());
  const hub = new HermesHub({ install: { bin: "unused", agentDir: "unused", home: "unused" } });
  t.after(() => hub.close());
  hub.api.request = api.request;
  await bindTestProfiles(store.db, hub, ["default", "ada", "bora"]);
  const ada = botIdOf(hub, "ada");
  const read = await readBoard(hub);
  assert.equal(read.boardRead, true);
  assert.deepEqual(read.blocked, [
    {
      id: "t-ask",
      title: "Card t-ask",
      botId: ada,
      kind: "needs_input",
      reason: "Which cover?",
      since: 1_800_000_300_000,
    },
    {
      id: "t-wall",
      title: "Card t-wall",
      botId: null,
      kind: "capability",
      reason: null,
      since: 1_800_000_000_000,
    },
    {
      id: "t-flaky",
      title: "Card t-flaky",
      botId: ada,
      kind: "transient",
      reason: null,
      since: 1_800_000_000_000,
    },
    {
      id: "t-stop",
      title: "Card t-stop",
      botId: ada,
      kind: "other",
      reason: null,
      since: 1_800_000_000_000,
    },
  ]);
  assert.deepEqual(read.working, [
    {
      id: "t-run",
      title: "Write the pages",
      botId: botIdOf(hub, "bora"),
      startedAt: 1_800_000_000_000,
    },
  ]);
});

test("an answer comments in the person's name and sends the card back; a card that moved or is gone is refused", async () => {
  const cards = [card("t-ask", "blocked", "needs_input"), card("t-done", "done", null)];
  const { api, requests } = board(cards);
  assert.deepEqual(await answerCard(api, { id: "t-ask", text: "The blue one." }, "Deniz"), {
    id: "t-ask",
  });
  const writes = requests.filter((each) => each.method !== "GET");
  assert.deepEqual(writes, [
    {
      method: "POST",
      path: "/api/plugins/kanban/tasks/t-ask/comments",
      body: { body: "The blue one.", author: "Deniz" },
    },
    { method: "PATCH", path: "/api/plugins/kanban/tasks/t-ask", body: { status: "ready" } },
  ]);
  await assert.rejects(answerCard(api, { id: "t-ask", text: "Again" }, "Deniz"), CardMoved);
  await assert.rejects(answerCard(api, { id: "t-done", text: "Late" }, "Deniz"), CardMoved);
  await assert.rejects(answerCard(api, { id: "t-gone", text: "Hello" }, "Deniz"), CardNotFound);
  assert.equal(
    requests.filter((each) => each.method !== "GET").length,
    2,
    "a refused answer writes nothing",
  );
});
