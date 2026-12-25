import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesApiError, type HermesHub } from "@novogent/hermes";

import { boardAction, boardResult, executeBoard } from "./board-actions";
import { enrollmentFixture } from "./enrollment.fixtures";

const id = "task-1";
const create = {
  op: "createCard",
  title: "Review",
  body: "Check totals",
  assign: true,
  goalMode: true,
} as const;

function board(hub: HermesHub, title: string) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const task = { id, title, status: "blocked", assignee: "default", comment_count: 1 };
  const events = [
    { id: 1, kind: "blocked", payload: { reason: "Confirm totals" }, created_at: 21 },
  ];
  const detail = {
    task,
    comments: [],
    events,
    links: { parents: [], children: [] },
    link_tasks: [],
    attachments: [],
  };
  const worker = { task_id: id, task_title: title, profile: "default" };
  hub.api.request = async (method, path, input) => {
    calls.push({ method, path, body: input.body });
    if (path === "/api/plugins/kanban/board")
      return input.schema.parse({ columns: [{ name: "blocked", tasks: [task] }] });
    if (path === "/api/plugins/kanban/workers/active")
      return input.schema.parse({ workers: [worker] });
    if (path === "/api/plugins/kanban/tasks" && input.body && typeof input.body === "object")
      return input.schema.parse({ task: { ...task, assignee: null, ...input.body } });
    if (path.endsWith("/comments") || path.endsWith("/dispatch"))
      return input.schema.parse({ ok: true });
    if (path.endsWith("/reclaim")) throw new HermesApiError("No current run", 409);
    return input.schema.parse(detail);
  };
  return { calls, task, worker, detail };
}

test("card writes use the selected profile, preserve the transfer key and distinguish clearing from keeping", async (t) => {
  const { installations, connect, second, roster } = await enrollmentFixture(t);
  const first = await installations.resolve();
  const local = board(first, "Original");
  const remote = board(second, "Transferred");
  const discover = second.discover;
  second.discover = async () => {
    const home = await discover();
    return {
      ...home,
      profiles: [
        ...home.profiles,
        { profile: { name: "ada", is_default: false }, proof: "1:2:4", previousNames: [] },
      ],
    };
  };
  await installations.attachRemote(connect());
  const target = (await roster()).find((bot) => bot.profileName === "ada");
  assert.ok(target);
  const profile = target.profileName;
  const made = await executeBoard(second, profile, {
    ...create,
    priority: 2,
    idempotencyKey: "transfer-1",
  });
  assert.ok(
    made.op === "createCard" && "value" in made.outcome && made.outcome.value.assignee === profile,
  );
  await executeBoard(second, profile, { ...create, assign: false });
  await executeBoard(second, profile, { op: "updateCard", id, patch: { assign: true } });
  await executeBoard(second, profile, { op: "updateCard", id, patch: { assign: false } });
  await executeBoard(second, profile, {
    op: "updateCard",
    id,
    patch: { status: "done", result: null, summary: "Complete" },
  });
  await executeBoard(second, profile, { op: "comment", id, body: "Approved", author: "Owner" });
  await executeBoard(second, profile, { op: "makeReady", id });
  const base = { title: create.title, body: create.body, goal_mode: true };
  assert.deepEqual(
    remote.calls.map((call) => call.body),
    [
      { ...base, assignee: "ada", priority: 2, idempotency_key: "transfer-1" },
      base,
      { assignee: "ada" },
      { assignee: "" },
      { status: "done", result: null, summary: "Complete" },
      { body: "Approved", author: "Owner" },
      { status: "ready" },
    ],
  );
  assert.deepEqual(local.calls, []);
});

test("matching local IDs on two homes keep their own board, detail, blocked state and workers", async (t) => {
  const { installations, connect, second, roster } = await enrollmentFixture(t);
  const first = await installations.resolve();
  await installations.attachRemote(connect());
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id && a.profileName === b.profileName);
  for (const [hub, bot, title] of [
    [first, a, "Original"],
    [second, b, "Other"],
  ] as const) {
    const { task, worker, detail } = board(hub, title);
    const expected = {
      readBoard: { columns: [{ name: "blocked", cards: [task] }], assignees: [] },
      listCards: [task],
      blockedOnPerson: [
        { card: task, stuck: "asked", reason: "Confirm totals", since: 21, later: [] },
      ],
      activeWorkers: [worker],
    };
    for (const op of ["readBoard", "listCards", "blockedOnPerson", "activeWorkers"] as const) {
      assert.deepEqual(await executeBoard(hub, bot.profileName, { op }), {
        op,
        outcome: { value: expected[op] },
      });
    }
    assert.deepEqual(await executeBoard(hub, bot.profileName, { op: "readCardDetail", id }), {
      op: "readCardDetail",
      outcome: { value: detail },
    });
    const single = await executeBoard(hub, bot.profileName, { op: "readCard", id });
    assert.ok(
      single.op === "readCard" &&
        "value" in single.outcome &&
        single.outcome.value?.title === title,
    );
  }
});

test("the board rejects redirected commands, malformed responses and leaked Hermes errors", async (t) => {
  const { second } = await enrollmentFixture(t);
  assert.equal(boardAction.safeParse({ ...create, assignee: "another" }).success, false);
  assert.equal(
    boardAction.safeParse({ op: "updateCard", id, patch: { assignee: "another" } }).success,
    false,
  );
  assert.equal(
    boardAction.safeParse({ op: "updateCard", id, patch: { status: "running" } }).success,
    false,
  );
  assert.equal(boardAction.safeParse({ op: "readCard", id: "../other" }).success, false);
  assert.equal(
    boardResult.safeParse({ op: "reclaim", outcome: { value: false, error: "REFUSED" } }).success,
    false,
  );
  assert.equal(
    boardResult.safeParse({ op: "reclaim", outcome: { error: "REFUSED", message: "private" } })
      .success,
    false,
  );
  const { calls } = board(second, "Other");
  const redirect = { ...create, profile: "other" };
  assert.deepEqual(await executeBoard(second, "default", redirect), {
    op: "createCard",
    outcome: { error: "REFUSED" },
  });
  assert.deepEqual(calls, []);
  assert.deepEqual(await executeBoard(second, "default", { op: "reclaim", id, reason: "Move" }), {
    op: "reclaim",
    outcome: { value: false },
  });
  for (const [status, error] of [
    [404, "NOT_FOUND"],
    [400, "REFUSED"],
    [409, "REFUSED"],
    [500, "UNAVAILABLE"],
  ] as const) {
    second.api.request = async () => {
      throw new HermesApiError("Private host detail", status);
    };
    const result = await executeBoard(second, "default", { op: "schedule", id, reason: "Hold" });
    assert.deepEqual(result, { op: "schedule", outcome: { error } });
  }
  second.api.request = async () => {
    throw new Error("Private host detail");
  };
  assert.deepEqual(await executeBoard(second, "default", { op: "dispatchNow" }), {
    op: "dispatchNow",
    outcome: { error: "UNAVAILABLE" },
  });
});
