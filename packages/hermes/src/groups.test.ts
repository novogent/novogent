import assert from "node:assert/strict";
import { test } from "node:test";

import { ROOM_THREAD, threadFor } from "./groups.ts";

const room = (routing: string | null) => ({
  room: {
    room_id: "g-1",
    name: "Planning",
    created_at: 0,
    members: [
      { member_id: "m-ada", profile: "ada", handle: "ada" },
      { member_id: "m-bora", profile: "bora", handle: "Bora" },
    ],
  },
  context: routing === null ? null : { purpose: "", notes: "", routing, lead_member_id: "m-ada" },
});

test("a room where everyone answers keeps every message in its one thread", () => {
  assert.equal(threadFor(room("everyone"), "Who takes the invoices?", "e-12345678"), ROOM_THREAD);
  assert.equal(threadFor(room(null), "Who takes the invoices?", "e-12345678"), ROOM_THREAD);
});

test("in a room that routes, a message naming nobody opens its own topic for the lead or the pick", () => {
  assert.equal(
    threadFor(room("lead"), "Who takes the invoices?", "e-12345678"),
    "topic-e-12345678",
  );
  assert.equal(threadFor(room("auto"), "mail me at a@b.example", "e-87654321"), "topic-e-87654321");
});

test("a message naming a member or everyone stays in the conversation, whatever the routing", () => {
  assert.equal(threadFor(room("lead"), "@bora can you check?", "e-1"), ROOM_THREAD);
  assert.equal(threadFor(room("lead"), "thanks @ADA, good", "e-2"), ROOM_THREAD);
  // Hermes reads a dot as part of a name, so "@ada." names nobody there either.
  assert.equal(threadFor(room("lead"), "thanks @ada.", "e-5"), "topic-e-5");
  assert.equal(threadFor(room("auto"), "@everyone one line each", "e-3"), ROOM_THREAD);
  assert.equal(threadFor(room("lead"), "ask @someone-else", "e-4"), "topic-e-4");
});
