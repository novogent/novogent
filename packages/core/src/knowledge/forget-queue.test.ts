import assert from "node:assert/strict";
import { test } from "node:test";

import { createForgetQueueOn, type QueueTimers } from "./forget-queue.ts";

/** A clock the test moves by hand. */
function fakeClock() {
  let now = 0;
  let next = 1;
  const due = new Map<number, { at: number; run: () => void }>();
  const timers: QueueTimers<number> = {
    set(run, ms) {
      const id = next++;
      due.set(id, { at: now + ms, run });
      return id;
    },
    clear(id) {
      due.delete(id);
    },
  };
  const advance = async (ms: number) => {
    now += ms;
    for (const [id, timer] of due) {
      if (timer.at <= now) {
        due.delete(id);
        timer.run();
      }
    }
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { timers, advance, pending: () => due.size };
}

test("a forget hides the entry at once and is sent only when the undo window closes", async () => {
  const clock = fakeClock();
  const sent: string[] = [];
  const queue = createForgetQueueOn(
    { delayMs: 6000, commit: async (id) => void sent.push(id) },
    clock.timers,
  );
  const seen: ReadonlySet<string>[] = [];
  queue.subscribe(() => seen.push(queue.hidden()));

  queue.forget("a");
  assert.deepEqual([...queue.hidden()], ["a"]);
  await clock.advance(5999);
  assert.deepEqual(sent, [], "nothing is sent while the undo is offered");
  await clock.advance(1);
  assert.deepEqual(sent, ["a"]);
  assert.deepEqual([...queue.hidden()], [], "the entry is no longer held once its forget landed");
  assert.notEqual(seen[0], seen.at(-1), "each change is a new set, so a store snapshot changes");
});

test("an undo inside the window keeps the entry and sends nothing; after it, undo is refused", async () => {
  const clock = fakeClock();
  const sent: string[] = [];
  const queue = createForgetQueueOn(
    { delayMs: 6000, commit: async (id) => void sent.push(id) },
    clock.timers,
  );
  queue.forget("a");
  queue.forget("b");
  assert.equal(queue.undo("a"), true);
  assert.deepEqual([...queue.hidden()], ["b"]);
  await clock.advance(6000);
  assert.deepEqual(sent, ["b"]);
  assert.equal(queue.undo("b"), false, "a forget that was sent cannot be taken back");
  assert.equal(clock.pending(), 0);
});

test("a released forget is sent at once and its timer no longer runs", async () => {
  const clock = fakeClock();
  const sent: string[] = [];
  const queue = createForgetQueueOn(
    { delayMs: 60_000, commit: async (id) => void sent.push(id) },
    clock.timers,
  );
  queue.forget("a");
  queue.release("a");
  queue.release("missing");
  await clock.advance(0);
  assert.deepEqual(sent, ["a"]);
  assert.equal(clock.pending(), 0);
  assert.equal(queue.undo("a"), false, "the undo window closed when it was released");
});

test("a failed forget shows the entry again and reports why", async () => {
  const clock = fakeClock();
  const failed: string[] = [];
  const queue = createForgetQueueOn(
    {
      delayMs: 10,
      commit: async () => {
        throw new Error("hermes refused");
      },
      onFailed: (id) => failed.push(id),
    },
    clock.timers,
  );
  queue.forget("a");
  await clock.advance(10);
  assert.deepEqual(failed, ["a"]);
  assert.deepEqual([...queue.hidden()], []);
});

test("flush sends every waiting forget now; clear drops them unsent", async () => {
  const clock = fakeClock();
  const sent: string[] = [];
  const queue = createForgetQueueOn(
    { delayMs: 6000, commit: async (id) => void sent.push(id) },
    clock.timers,
  );
  queue.forget("a");
  queue.forget("a");
  queue.forget("b");
  await queue.flush();
  assert.deepEqual(sent.sort(), ["a", "b"], "a repeated forget is sent once");
  assert.equal(clock.pending(), 0);

  queue.forget("c");
  queue.clear();
  await clock.advance(6000);
  assert.deepEqual(sent.sort(), ["a", "b"]);
  assert.deepEqual([...queue.hidden()], []);
});
