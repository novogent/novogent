import assert from "node:assert/strict";
import { test } from "node:test";

import { boundedSender, LIVE_BACKLOG } from "./live-socket";

test("a page that stops reading loses its live socket instead of filling the server's memory", () => {
  const sent: unknown[] = [];
  let ended = 0;
  const socket = {
    bufferedAmount: 0,
    addEventListener: () => undefined,
    send: (data: unknown) => sent.push(data),
    terminate: () => {
      ended += 1;
    },
  };
  const bounded = boundedSender(socket);
  bounded.send("read");
  socket.bufferedAmount = LIVE_BACKLOG;
  bounded.send("still read");
  socket.bufferedAmount = LIVE_BACKLOG + 1;
  bounded.send("too much");
  assert.deepEqual(sent, ["read", "still read"]);
  assert.equal(ended, 1);
});
