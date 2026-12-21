import assert from "node:assert/strict";
import { test } from "node:test";

import { chatReducer, initialChatState } from "../chat.ts";
import { messageId, retryMessage, type OutgoingMessage } from "../chat/message-id.ts";

test("sends started in the same millisecond have distinct IDs", (t) => {
  t.mock.method(Date, "now", () => 10_000);
  const first = messageId();
  const second = messageId();
  assert.match(first, /^[A-Za-z0-9_-]{8,64}$/);
  assert.notEqual(first, second);
});

test("retry keeps the original send and its late echo does not add a second message", () => {
  const original: OutgoingMessage = {
    text: "> Launch plan\n\nReview this",
    how: "queue",
    note: "plan",
    files: [
      {
        local: { kind: "file", name: "launch.txt" },
        upload: { kind: "file", name: "launch.txt", ref: "@file:launch.txt" },
      },
    ],
  };
  const sent = { type: "sent", id: "original", text: "Review this", at: 1 } as const;
  const shown = chatReducer(initialChatState, sent);
  const failed = chatReducer(shown, { type: "sendFailed", id: sent.id });
  const [message] = failed.pending;
  assert.ok(message);
  const next = retryMessage(message, original);
  assert.ok(next);
  assert.deepEqual(next, { id: "original", ...original });
  const withdrawn = chatReducer(failed, { type: "withdraw", id: message.id });
  const retried = chatReducer(withdrawn, { ...sent, id: next.id, at: 2 });
  const echoed = chatReducer(retried, {
    type: "event",
    at: 3,
    event: {
      type: "said",
      id: "echo",
      clientId: "original",
      text: original.text,
      at: 1,
      author: { name: "Sender" },
      mode: "sent",
    },
  });
  assert.equal(echoed.pending.length, 1);
});

test("a dropped queue entry starts a fresh send and a pending one cannot be retried", () => {
  const message = { id: "queued-1", text: "Revised text", at: 1 };
  assert.equal(retryMessage({ ...message, state: "sending" }, undefined), null);
  const next = retryMessage({ ...message, state: "failed" }, undefined);
  assert.ok(next);
  assert.notEqual(next.id, message.id);
  assert.equal(next.text, "Revised text");
});
