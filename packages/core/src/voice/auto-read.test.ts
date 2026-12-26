import assert from "node:assert/strict";
import { test } from "node:test";

import { chatReducer, initialChatState, type ChatState } from "../chat.ts";
import { timeline } from "../chat/timeline.ts";
import type { ChatEvent } from "@novogent/api/schemas/chat";
import { replyToRead } from "./auto-read.ts";

const heard = (state: ChatState, at: number, ...events: ChatEvent[]): ChatState =>
  events.reduce((before, event) => chatReducer(before, { type: "event", event, at }), state);
const sent = (state: ChatState, at: number): ChatState =>
  chatReducer(state, { type: "sent", id: "m1", text: "How many?", at });
const look = (state: ChatState, since: number) => replyToRead(state, timeline(state), since);
const end = (status: "complete" | "interrupted", text: string): ChatEvent => ({
  type: "turn.end",
  status,
  text,
});

test("the reply to a message sent here is read once it is finished", () => {
  let state = sent(initialChatState, 1_000);
  state = chatReducer(state, { type: "accepted", id: "m1", mode: "sent" });
  state = heard(state, 1_500, { type: "turn.start", at: 1_500 });
  assert.equal(look(state, 1_000), "wait");
  const reply = look(heard(state, 2_000, end("complete", "Three.")), 1_000);
  assert.ok(reply && reply !== "wait");
  assert.equal(reply.text, "Three.");
});

test("a message that never went out leaves no later reply to read", () => {
  const failed = chatReducer(sent(initialChatState, 1_000), { type: "sendFailed", id: "m1" });
  assert.equal(look(failed, 1_000), null);
});

test("a stopped reply is not read, nor one that ended while the message still waited", () => {
  const running = heard(initialChatState, 500, { type: "turn.start", at: 500 });
  let queued = sent(running, 1_000);
  queued = chatReducer(queued, { type: "accepted", id: "m1", mode: "queued", queueId: "q1" });
  assert.equal(look(heard(queued, 2_000, end("complete", "Before.")), 1_000), "wait");
  const own = chatReducer(sent(running, 1_000), { type: "accepted", id: "m1", mode: "steered" });
  assert.equal(look(heard(own, 2_000, end("interrupted", "Thr")), 1_000), null);
});
