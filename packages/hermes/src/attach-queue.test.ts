import assert from "node:assert/strict";
import { test } from "node:test";

import { AttachQueue } from "./attach-queue.ts";

/** An attach that ends when the test says so, recording when it started. */
function attaches(queue: AttachQueue, started: string[]) {
  const ends = new Map<string, () => void>();
  const ask = (profile: string) =>
    queue.run(profile, () => {
      started.push(profile);
      return new Promise<void>((resolve) => ends.set(profile, resolve));
    });
  const end = async (profile: string) => {
    ends.get(profile)?.();
    // The queue starts the next attach once the ended one has settled.
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { ask, end };
}

test("attaches wait beyond the limit, and the one a person opens goes first", async () => {
  const started: string[] = [];
  const queue = new AttachQueue(2);
  const { ask, end } = attaches(queue, started);
  for (const profile of ["a", "b", "c", "d", "e"]) void ask(profile);
  assert.deepEqual(started, ["a", "b"]);
  queue.prefer("e");
  assert.deepEqual(started, ["a", "b", "e"]);
  await end("a");
  // Three still run, over the limit of two, so nothing more starts until two have ended.
  assert.deepEqual(started, ["a", "b", "e"]);
  await end("b");
  await end("e");
  assert.deepEqual(started, ["a", "b", "e", "c", "d"]);
});

test("a Bot named before its attach is asked for skips the line when it is", async () => {
  const started: string[] = [];
  const queue = new AttachQueue(1);
  const { ask } = attaches(queue, started);
  void ask("a");
  void ask("b");
  queue.prefer("c");
  void ask("c");
  assert.deepEqual(started, ["a", "c"]);
});
