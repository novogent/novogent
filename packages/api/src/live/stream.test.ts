import assert from "node:assert/strict";
import { test } from "node:test";

import { STREAM_BACKLOG, streamFrom } from "./stream";

test("a stream nobody reads ends and stops listening once too many values wait", async () => {
  let emit: (value: number) => void = () => undefined;
  let listening = true;
  const stream = streamFrom<number>((listener) => {
    emit = listener;
    return () => {
      listening = false;
    };
  }, undefined);
  const first = stream.next();
  emit(0);
  assert.equal((await first).value, 0);
  for (let value = 1; value <= STREAM_BACKLOG; value++) emit(value);
  assert.equal(listening, true);
  emit(STREAM_BACKLOG + 1);
  assert.equal(listening, false);
  await assert.rejects(stream.next(), /not read/);
});
