import assert from "node:assert/strict";
import { test } from "node:test";

import { STREAM_BACKLOG, streamFrom, watchStream } from "./stream";

test("a stream that breaks off is told once and still ends with its error for the reader", async () => {
  const broken = new Error("The gateway went away");
  const told: unknown[] = [];
  const stream = watchStream(
    (async function* () {
      yield 1;
      throw broken;
    })(),
    (error) => told.push(error),
  ) as AsyncIterator<number>;
  assert.equal((await stream.next()).value, 1);
  await assert.rejects(stream.next(), broken);
  assert.deepEqual(told, [broken]);
});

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
