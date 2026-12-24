import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import {
  ChatBusy,
  HermesHub,
  NoSuchMessage,
  NoSuchTopic,
  TopicTitleTaken,
  type Topic,
} from "@novogent/hermes";

import { executeTopic, topicAction, topicResult } from "./topic-actions";

const row: Topic = {
  id: "session-1",
  title: "Orders",
  preview: null,
  lastReply: null,
  failed: false,
  at: 20,
  startedAt: 10,
  messages: 2,
  running: false,
  pinned: false,
  archived: false,
};

function home(t: TestContext) {
  const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
  t.after(() => hub.close());
  return hub;
}

test("topic commands cannot select a profile and results belong to their operation", () => {
  const action = { op: "archive", topic: row.id, archived: true };
  assert.equal(topicAction.safeParse({ ...action, profile: "ada" }).success, false);
  assert.equal(topicAction.safeParse({ ...action, botId: "other" }).success, false);
  assert.equal(topicAction.safeParse({ op: "branch", rowId: 0 }).success, false);
  assert.equal(topicAction.safeParse({ op: "create", title: "  " }).success, false);
  assert.equal(topicResult.safeParse({ op: "branch", outcome: "TITLE_TAKEN" }).success, false);
  const extra = { op: "list", topics: [{ ...row, profile: "ada" }] };
  assert.equal(topicResult.safeParse(extra).success, false);
});

test("topic changes stay on the selected home even with identical profile and session names", async (t) => {
  const first = home(t);
  const second = home(t);
  first.bot("ada").listTopics = async () => [row];
  const bot = second.bot("ada");
  const local = { ...row };
  bot.createTopic = async (title) => ({ ...local, title: title ?? null });
  const branches: [string | null, number][] = [];
  bot.branchTopic = async (topic, rowId) => {
    branches.push([topic, rowId]);
    return { ...local, id: "branch" };
  };
  bot.renameTopic = async (topic, title) => {
    assert.equal(topic, row.id);
    local.title = title;
  };
  bot.archiveTopic = async (topic, archived) => {
    assert.equal(topic, row.id);
    local.archived = archived;
  };
  bot.pinTopic = async (topic, pinned) => {
    assert.equal(topic, row.id);
    local.pinned = pinned;
  };
  const newer = { ...row, id: "newer", archived: true, at: 30 };
  const older = { ...row, id: "older", archived: true, at: null };
  bot.listTopics = async (options) =>
    [older, newer, local].filter((r) => r.archived === options?.archived);

  const run = async (action: Parameters<typeof executeTopic>[2]) =>
    topicResult.parse(await executeTopic(second, "ada", action));
  assert.deepEqual(await run({ op: "create", title: "Sales" }), {
    op: "create",
    outcome: { ...row, title: "Sales" },
  });
  const branch = { op: "branch", outcome: { ...row, id: "branch" } };
  assert.deepEqual(await run({ op: "branch", topic: row.id, rowId: 7 }), branch);
  assert.deepEqual(await run({ op: "branch", rowId: 8 }), branch);
  assert.deepEqual(branches, [
    [row.id, 7],
    [null, 8],
  ]);
  await run({ op: "rename", topic: row.id, title: "Sales" });
  await run({ op: "archive", topic: row.id, archived: true });
  await run({ op: "pin", topic: row.id, pinned: true });
  assert.deepEqual(await run({ op: "list", archived: true }), {
    op: "list",
    topics: [{ ...row, title: "Sales", archived: true, pinned: true }, newer, older],
  });
  assert.deepEqual(await executeTopic(first, "ada", { op: "list", archived: false }), {
    op: "list",
    topics: [row],
  });
});

test("topic refusals preserve the operation and unexpected failures propagate", async (t) => {
  const hub = home(t);
  const bot = hub.bot("ada");
  const taken = async () => {
    throw new TopicTitleTaken();
  };
  bot.createTopic = taken;
  bot.renameTopic = taken;
  bot.branchTopic = async (_, rowId) => {
    if (rowId === 7) throw new ChatBusy();
    throw new NoSuchMessage();
  };
  bot.pinTopic = async () => {
    throw new NoSuchTopic();
  };
  const failure = new Error("offline");
  bot.archiveTopic = async () => {
    throw failure;
  };
  const refused = async (action: Parameters<typeof executeTopic>[2], outcome: string) => {
    const result = await executeTopic(hub, "ada", action);
    assert.deepEqual(topicResult.parse(result), { op: action.op, outcome });
  };
  await refused({ op: "create", title: "Bot Chat" }, "TITLE_TAKEN");
  await refused({ op: "rename", topic: row.id, title: "Bot Chat" }, "TITLE_TAKEN");
  await refused({ op: "branch", rowId: 7 }, "CHAT_BUSY");
  await refused({ op: "branch", rowId: 8 }, "NO_SUCH_MESSAGE");
  await refused({ op: "pin", topic: row.id, pinned: true }, "NO_SUCH_TOPIC");
  await assert.rejects(
    executeTopic(hub, "ada", { op: "archive", topic: row.id, archived: false }),
    failure,
  );
});
