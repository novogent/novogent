import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { createTestDatabase, type TestDatabase } from "@novogent/db/testing";

import type { ChatEvent, HistoryItem } from "../schemas/chat";
import { attachBackups, keepBackupReply } from "./backup-replies";

// Which model wrote a reply, from the end of its turn to the history a reader loads later.

let store: TestDatabase;
beforeEach(() => {
  store = createTestDatabase();
});
afterEach(() => store.close());

const chat = { botId: "ada", topic: null };
const backup = { model: "gpt-6", usual: "claude-opus-5", reason: "limit" } as const;
const ended = (rowId: number, by?: typeof backup): ChatEvent => ({
  type: "turn.end",
  status: "complete",
  text: "Done.",
  assistantRowId: rowId,
  ...(by ? { backup: by } : {}),
});
const reply = (rowId: number): HistoryItem => ({
  kind: "message",
  id: String(rowId),
  rowId,
  role: "assistant",
  text: "Done.",
  at: 1,
});
const namedOn = async (botId: string, rowId: number) => {
  const [item] = await attachBackups(store.db, botId, [reply(rowId)]);
  return item?.kind === "message" ? item.backup : undefined;
};

test("a reply a backup wrote says so in the history, however many streams told of it", async () => {
  await Promise.all([
    keepBackupReply(store.db, chat, ended(7, backup)),
    keepBackupReply(store.db, chat, ended(7, backup)),
  ]);
  assert.deepEqual(await namedOn("ada", 7), backup);
});

test("the Bot's own model is not named, and another Bot's row is not taken for it", async () => {
  await keepBackupReply(store.db, chat, ended(8));
  await keepBackupReply(store.db, chat, ended(7, backup));
  assert.equal(await namedOn("ada", 8), undefined);
  assert.equal(await namedOn("bora", 7), undefined);
});
