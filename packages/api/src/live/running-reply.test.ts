import assert from "node:assert/strict";
import { test } from "node:test";

import type { ChatEvent, PlanItem } from "../schemas/chat";
import { followReply, type RunningReply } from "./running-reply";

const item = (id: string, status: PlanItem["status"]): PlanItem => ({ id, text: id, status });
const after = (events: ChatEvent[], from: RunningReply | null = null) =>
  events.reduce(followReply, from);

test("a running reply counts the steps of its plan and names the one at work", () => {
  const reply = after([
    { type: "turn.start", at: 1000, by: { name: "Ada", id: "person:u1" } },
    {
      type: "plan",
      revision: 1,
      items: [
        item("read", "completed"),
        item("write", "in_progress"),
        item("send", "pending"),
        item("print", "cancelled"),
      ],
    },
    { type: "text", text: "Working on it" },
  ]);
  assert.deepEqual(reply, {
    startedAt: 1000,
    by: "u1",
    done: 1,
    total: 3,
    step: "write",
    asks: [],
  });
});

test("a stream that opens again replaces what was known, and one at rest clears it", () => {
  const before = after([
    { type: "turn.start", at: 1000 },
    { type: "plan", revision: 1, items: [item("read", "completed")] },
  ]);
  const again = after(
    [
      { type: "sync", running: true },
      { type: "turn.start", at: 1000 },
      { type: "plan", revision: 2, items: [item("read", "completed"), item("write", "completed")] },
    ],
    before,
  );
  assert.deepEqual([again?.done, again?.total], [2, 2]);
  assert.equal(after([{ type: "sync", running: false }], before), null);
  // A plan that arrives with no reply running is an old one.
  assert.equal(after([{ type: "plan", revision: 3, items: [item("read", "pending")] }]), null);
});
