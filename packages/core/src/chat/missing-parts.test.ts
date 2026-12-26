import assert from "node:assert/strict";
import { test } from "node:test";

import type { HistoryItem } from "@novogent/api/schemas/chat";

import { chatReducer, initialChatState } from "../chat.ts";
import { missingGroups } from "./missing-parts.ts";
import { timeline } from "./timeline.ts";

const down = { kind: "connection", name: "gmail", why: "failed" } as const;
const memory = { kind: "memory", name: null, why: "failed" } as const;

test("parts that share a reason make one line, and memory the box already names is left out", () => {
  const signedOut = { ...down, name: "slack", why: "signIn" } as const;
  const groups = missingGroups([down, memory, signedOut], false);
  assert.deepEqual(
    groups.map(({ why, connections, memory: also }) => [why, connections.length, also]),
    [
      ["failed", 1, true],
      ["signIn", 1, false],
    ],
  );
  assert.deepEqual(missingGroups([memory], true), []);
});

test("a stored reply learns what it was written without, and no other reply does", () => {
  const reply = (rowId: number): HistoryItem => ({
    kind: "message",
    id: String(rowId),
    rowId,
    role: "assistant",
    text: "Done.",
    at: rowId,
  });
  const ask: HistoryItem = { ...reply(2), role: "user", text: "And now?" } as HistoryItem;
  const state = chatReducer(
    { ...initialChatState, items: [reply(1), ask, reply(3)], loaded: true },
    { type: "event", event: { type: "without", rowId: 3, parts: [down] }, at: 0 },
  );
  const turns = timeline(state).flatMap((entry) => (entry.kind === "turn" ? [entry] : []));
  assert.deepEqual(
    turns.map(({ without }) => without),
    [undefined, [down]],
  );
});
