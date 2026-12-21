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

test("focus changes share one foreground slot and leave the other installation free", async () => {
  const started: string[] = [];
  const home = new AttachQueue(1, 2);
  const { ask, end } = attaches(home, started);
  const tasks = [ask("a"), ask("b"), ask("c")];
  home.prefer("c");
  home.prefer("b");
  home.prefer("d");
  tasks.push(ask("d"));
  await assert.rejects(ask("e"), /queue is full/);
  assert.deepEqual(started, ["a", "c"]);
  assert.equal(await new AttachQueue(1).run("a", async () => "online"), "online");
  await end("c");
  assert.deepEqual(started, ["a", "c", "d"]);
  await end("a");
  await end("d");
  await end("b");
  await Promise.all(tasks);
});

test("a retired or expired attach never reaches a replacement profile", async () => {
  const home = new AttachQueue(1, 1, 15);
  const hold = Promise.withResolvers<void>();
  const first = home.run("main", () => hold.promise);
  const lifetime = new AbortController();
  const stale = async () => assert.fail("stale attach started");
  const waiting = home.run("ada", stale, lifetime.signal);
  lifetime.abort();
  await assert.rejects(waiting, { name: "AbortError" });
  await assert.rejects(home.run("ada", stale, lifetime.signal), { name: "AbortError" });
  await assert.rejects(home.run("ada", stale), /queue timed out/);
  hold.resolve();
  await first;
  assert.equal(await home.run("ada", async () => "replacement"), "replacement");
});

test("a Bot named before its attach is asked for skips the line when it is", async () => {
  const started: string[] = [];
  const queue = new AttachQueue(1);
  const { ask, end } = attaches(queue, started);
  const a = ask("a");
  const b = ask("b");
  queue.prefer("c");
  const c = ask("c");
  assert.deepEqual(started, ["a", "c"]);
  await end("a");
  await end("c");
  await end("b");
  await Promise.all([a, b, c]);
});
