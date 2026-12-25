import assert from "node:assert/strict";
import { test } from "node:test";

import type { Board } from "@novogent/api/schemas/board";

import { boardSize, botTasks, cardMoves, moveOnBoard, restoreTarget, todaysWork } from "./board.ts";

const card = (id: string, status: Board["columns"][number]["status"]) => ({
  id,
  title: id,
  status,
  botId: "ada",
  goalMode: false,
  priority: "normal" as const,
  until: null,
  commentCount: 0,
  progress: null,
  summary: null,
  createdAt: null,
  startedAt: null,
  completedAt: null,
});

// The API lists every column in Hermes's workflow order, empty ones too.
const board: Board = {
  offline: [],
  columns: [
    { status: "triage", cards: [] },
    { status: "todo", cards: [card("t-1", "todo")] },
    { status: "scheduled", cards: [] },
    { status: "ready", cards: [] },
    { status: "running", cards: [] },
    { status: "blocked", cards: [card("t-3", "blocked"), card("t-4", "blocked")] },
    { status: "review", cards: [] },
    { status: "done", cards: [card("t-2", "done")] },
  ],
};

test("a moved card heads the column it went to until Hermes answers, and an archived one leaves the board", () => {
  const moved = moveOnBoard(board, "t-1", "done");
  const of = (next: Board, status: string) =>
    next.columns
      .find((column) => column.status === status)
      ?.cards.map((each) => [each.id, each.status]);
  assert.deepEqual(of(moved, "done"), [
    ["t-1", "done"],
    ["t-2", "done"],
  ]);
  assert.deepEqual(of(moved, "todo"), []);
  assert.equal(boardSize(moved), 4);
  assert.equal(boardSize(moveOnBoard(board, "t-3", "archived")), 3);
  assert.equal(moveOnBoard(board, "t-gone", "done"), board);

  const id = "c~0123456789abcdef0123456789abcdef";
  const partial: Board = {
    offline: ["00000000-0000-4000-8000-000000000001"],
    columns: board.columns.map((column) =>
      column.status === "todo" ? { ...column, cards: [...column.cards, card(id, "todo")] } : column,
    ),
  };
  const changed = moveOnBoard(partial, id, "done");
  assert.deepEqual(changed.offline, partial.offline);
  assert.deepEqual(of(changed, "todo"), [["t-1", "todo"]]);
  assert.deepEqual(of(changed, "done"), [
    [id, "done"],
    ["t-2", "done"],
  ]);
});

test("a card offers the moves Hermes allows from where it stands, and an undone archive never restarts work by itself", () => {
  assert.deepEqual(cardMoves("todo"), ["triage", "ready", "scheduled", "done"]);
  assert.deepEqual(cardMoves("ready"), ["triage", "scheduled", "blocked", "done"]);
  assert.deepEqual(cardMoves("running"), ["triage", "scheduled", "blocked", "done"]);
  assert.deepEqual(cardMoves("blocked"), ["triage", "ready", "scheduled", "done"]);
  assert.deepEqual(cardMoves("scheduled"), ["triage", "ready", "done"]);
  assert.deepEqual(cardMoves("done"), ["triage", "ready", "scheduled"]);
  assert.equal(restoreTarget("running"), "ready");
  assert.equal(restoreTarget("review"), "ready");
  assert.equal(restoreTarget("blocked"), "scheduled");
  assert.equal(restoreTarget("scheduled"), "scheduled");
  assert.equal(restoreTarget("todo"), "todo");
  assert.equal(restoreTarget("done"), "done");
  assert.equal(restoreTarget("archived"), "archived");
});

test("a Bot's tasks are its cards not done yet, waiting on a person before the ones not started", () => {
  const other = { ...card("t-5", "running"), botId: "bora" };
  const withOther: Board = {
    ...board,
    columns: board.columns.map((column) =>
      column.status === "running" ? { ...column, cards: [other] } : column,
    ),
  };
  assert.deepEqual(
    botTasks(withOther, "ada").map((task) => task.id),
    ["t-3", "t-4", "t-1"],
  );
  assert.deepEqual(botTasks(withOther, "cem"), []);
});

test("today's work counts the tasks done since midnight against those and the open ones", () => {
  const now = new Date(2026, 11, 17, 15).getTime();
  const today: Board = {
    ...board,
    columns: board.columns.map((column) =>
      column.status === "done"
        ? {
            ...column,
            cards: [
              { ...card("t-2", "done"), completedAt: new Date(2026, 11, 17, 9).getTime() },
              { ...card("t-6", "done"), completedAt: new Date(2026, 11, 16, 22).getTime() },
            ],
          }
        : column,
    ),
  };
  const work = todaysWork(today, now);
  assert.equal(work?.done, 1);
  assert.equal(work?.total, 4);
  assert.deepEqual(
    work?.open.map((task) => task.id),
    ["t-3", "t-4", "t-1"],
  );
  assert.equal(
    todaysWork(
      { ...board, columns: board.columns.map((column) => ({ ...column, cards: [] })) },
      now,
    ),
    null,
  );
});
