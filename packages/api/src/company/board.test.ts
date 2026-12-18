import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesApiError } from "@novogent/hermes";
import { z } from "zod";

import {
  assignCard,
  CardGone,
  CardRefused,
  commentCard,
  createCard,
  moveCard,
  readBoard,
  readCard,
} from "./board";

// A stand-in for Hermes's Kanban routes (plugins/kanban/dashboard/plugin_api.py): the board, one
// card's detail, a create, a patch, a comment and the dispatch nudge, with the refusals Hermes
// gives for a card it lacks (404) and a move it does not allow (409).

interface Card {
  id: string;
  title: string;
  body: string | null;
  assignee: string | null;
  status: string;
  goal_mode: boolean;
  created_at: number;
  started_at: number | null;
  completed_at: number | null;
  latest_summary: string | null;
  result: string | null;
  comment_count: number;
  progress: { done: number; total: number } | null;
}

const card = (id: string, status: string, assignee: string | null = "ada"): Card => ({
  id,
  title: `Card ${id}`,
  body: "Do the thing",
  assignee,
  status,
  goal_mode: false,
  created_at: 1_800_000_000,
  started_at: null,
  completed_at: null,
  latest_summary: null,
  result: null,
  comment_count: 0,
  progress: null,
});

function hermes(cards: Card[], options: { refuse?: boolean } = {}) {
  const requests: { method: string; path: string; body?: unknown }[] = [];
  const comments: { id: number; author: string; body: string; created_at: number }[] = [];
  const api = {
    async request<T>(
      method: string,
      path: string,
      request: { body?: unknown; schema: z.ZodType<T> },
    ): Promise<T> {
      requests.push({ method, path, body: request.body });
      if (path === "/api/plugins/kanban/board") {
        // Hermes buckets a status outside its workflow into `todo` itself.
        const names = ["triage", "todo", "ready", "running", "blocked", "done"];
        const column = (status: string) => (names.includes(status) ? status : "todo");
        return request.schema.parse({
          columns: names.map((name) => ({
            name,
            tasks: cards.filter((each) => column(each.status) === name),
          })),
          assignees: ["ada", "bora"],
        });
      }
      if (path === "/api/plugins/kanban/dispatch") return request.schema.parse({ spawned: 1 });
      if (method === "POST" && path === "/api/plugins/kanban/tasks") {
        const body = z
          .object({ title: z.string(), body: z.string(), assignee: z.string().optional() })
          .parse(request.body);
        const made = {
          ...card(`t-${cards.length + 1}`, body.assignee ? "ready" : "todo", body.assignee),
          title: body.title,
          body: body.body,
        };
        cards.push(made);
        return request.schema.parse({ task: made });
      }
      const id = /\/tasks\/([\w-]+)/.exec(path)?.[1] ?? "";
      const found = cards.find((each) => each.id === id);
      if (!found) throw new HermesApiError("no such task", 404);
      if (path.endsWith("/comments")) {
        const body = z.object({ body: z.string(), author: z.string() }).parse(request.body);
        comments.push({ id: comments.length + 1, ...body, created_at: 1_800_000_100 });
        found.comment_count += 1;
        return request.schema.parse({ ok: true });
      }
      if (method === "PATCH") {
        if (options.refuse) throw new HermesApiError("blocked by parent", 409);
        const patch = z
          .object({
            status: z.string().optional(),
            assignee: z.string().optional(),
            result: z.string().nullable().optional(),
          })
          .parse(request.body);
        if (patch.status) found.status = patch.status;
        if (patch.result !== undefined) found.result = patch.result;
        if (patch.assignee !== undefined) found.assignee = patch.assignee || null;
        return request.schema.parse({ task: found });
      }
      return request.schema.parse({
        task: found,
        comments,
        events: [
          { id: 1, kind: "created", payload: null, created_at: 1_800_000_000 },
          { id: 2, kind: "assigned", payload: { assignee: "ada" }, created_at: 1_800_000_001 },
          { id: 3, kind: "heartbeat", payload: null, created_at: 1_800_000_002 },
          { id: 4, kind: "spawned", payload: { pid: 42 }, created_at: 1_800_000_003 },
          {
            id: 5,
            kind: "blocked",
            payload: { reason: "Which cover?" },
            created_at: 1_800_000_004,
          },
          { id: 6, kind: "gave_up", payload: null, created_at: 1_800_000_005 },
        ],
        links: { parents: ["t-up"], children: ["t-part"] },
        link_tasks: [
          { id: "t-up", title: "Pick the cover", status: "done" },
          { id: "t-part", title: "Write chapter one", status: "todo" },
        ],
      });
    },
  };
  return { api, requests, cards };
}

const dispatches = (requests: { path: string }[]) =>
  requests.filter((each) => each.path === "/api/plugins/kanban/dispatch").length;

test("the board lists every column in workflow order, and a status Hermes adds later lands in to do", async () => {
  const { api } = hermes([
    { ...card("t-1", "running"), latest_summary: "  Half done  ", started_at: 1_800_000_010 },
    card("t-2", "someday"),
    { ...card("t-3", "done"), completed_at: 1_800_000_020, progress: { done: 2, total: 2 } },
  ]);
  const board = await readBoard(api);
  assert.deepEqual(
    board.columns.map((column) => column.status),
    ["triage", "todo", "scheduled", "ready", "running", "blocked", "review", "done"],
  );
  const running = board.columns.find((column) => column.status === "running")?.cards[0];
  assert.equal(running?.summary, "Half done");
  assert.equal(running?.startedAt, 1_800_000_010_000);
  assert.equal(running?.botId, "ada");
  const done = board.columns.find((column) => column.status === "done")?.cards[0];
  assert.deepEqual(done?.progress, { done: 2, total: 2 });
  assert.equal(done?.completedAt, 1_800_000_020_000);
  const later = board.columns.find((column) => column.status === "todo")?.cards[0];
  assert.deepEqual([later?.id, later?.status], ["t-2", "todo"]);
});

test("a card's page names its history in the board's words and leaves Hermes's bookkeeping out", async () => {
  const { api } = hermes([{ ...card("t-1", "done"), result: "Wrote it" }]);
  const view = await readCard(api, "t-1");
  assert.deepEqual(
    view.history.map((event) => [event.kind, event.detail]),
    [
      ["created", null],
      ["assigned", "ada"],
      ["started", null],
      ["blocked", "Which cover?"],
      ["failed", null],
    ],
  );
  assert.equal(view.result, "Wrote it");
  assert.deepEqual(
    view.links.map((link) => [link.id, link.relation]),
    [
      ["t-up", "waitsOn"],
      ["t-part", "splitInto"],
    ],
  );
  await assert.rejects(readCard(api, "t-gone"), CardGone);
  await assert.rejects(readCard(api, "not a card id"), CardGone);
});

test("a card for a Bot starts at once, and a card on nobody waits without a nudge", async () => {
  const { api, requests } = hermes([]);
  const forBot = await createCard(api, {
    title: "Write the launch post",
    body: "Two paragraphs",
    botId: "bora",
    goalMode: true,
  });
  assert.equal(forBot.status, "ready");
  assert.equal(forBot.botId, "bora");
  assert.equal(dispatches(requests), 1);
  const create = requests.find((each) => each.method === "POST" && each.path.endsWith("/tasks"));
  assert.deepEqual(create?.body, {
    title: "Write the launch post",
    body: "Two paragraphs",
    assignee: "bora",
    goal_mode: true,
  });

  const onNobody = await createCard(api, {
    title: "Someday",
    body: "",
    botId: null,
    goalMode: false,
  });
  assert.equal(onNobody.status, "todo");
  assert.equal(dispatches(requests), 1);
});

test("moving to ready or giving a ready card to a Bot nudges the dispatcher; a refused move is named", async () => {
  const { api, requests } = hermes([card("t-1", "todo"), card("t-2", "ready", null)]);
  const moved = await moveCard(api, { id: "t-1", to: "ready" }, "Musa");
  assert.equal(moved.status, "ready");
  assert.equal(dispatches(requests), 1);
  await moveCard(api, { id: "t-1", to: "blocked", reason: "Waiting for the logo" }, "Musa");
  assert.deepEqual(requests.findLast((each) => each.method === "PATCH")?.body, {
    status: "blocked",
    block_reason: "Waiting for the logo",
  });
  assert.equal(dispatches(requests), 1);

  const given = await assignCard(api, { id: "t-2", botId: "bora" });
  assert.equal(given.botId, "bora");
  assert.equal(dispatches(requests), 2);
  await assignCard(api, { id: "t-2", botId: null });
  assert.deepEqual(requests.findLast((each) => each.method === "PATCH")?.body, { assignee: "" });

  await assert.rejects(moveCard(api, { id: "t-gone", to: "done" }, "Musa"), CardGone);
  const refusing = hermes([card("t-1", "todo")], { refuse: true });
  await assert.rejects(moveCard(refusing.api, { id: "t-1", to: "ready" }, "Musa"), CardRefused);
});

test("Hermes sees a card up next before a person completes it, and the Bot's result stays unless the person writes one", async () => {
  const { api, requests } = hermes([
    { ...card("t-1", "archived"), result: "Wrote it" },
    card("t-2", "running"),
    card("t-3", "done"),
  ]);
  const patches = () => requests.filter((each) => each.method === "PATCH").map((each) => each.body);

  const restored = await moveCard(api, { id: "t-1", to: "done" }, "Musa");
  assert.deepEqual(patches(), [
    { status: "ready" },
    { status: "done", result: "Wrote it", summary: "Marked done on the board by Musa." },
  ]);
  assert.deepEqual([restored.status, restored.result], ["done", "Wrote it"]);
  assert.equal(dispatches(requests), 0);

  await moveCard(api, { id: "t-2", to: "done", reason: "  Sent it myself  " }, "Musa");
  assert.deepEqual(patches().at(-1), {
    status: "done",
    result: "Sent it myself",
    summary: "Marked done on the board by Musa.",
  });

  await moveCard(api, { id: "t-3", to: "scheduled", reason: "After the launch" }, "Musa");
  assert.deepEqual(patches().slice(-2), [
    { status: "todo" },
    { status: "scheduled", block_reason: "After the launch" },
  ]);
});

test("a comment goes in under the person's name and shows on the card", async () => {
  const { api, requests } = hermes([card("t-1", "running")]);
  const view = await commentCard(api, { id: "t-1", text: "Use the blue cover" }, "Musa");
  assert.deepEqual(requests.find((each) => each.path.endsWith("/comments"))?.body, {
    body: "Use the blue cover",
    author: "Musa",
  });
  assert.equal(view.commentCount, 1);
  assert.deepEqual(
    view.comments.map((each) => [each.author, each.text]),
    [["Musa", "Use the blue cover"]],
  );
});
