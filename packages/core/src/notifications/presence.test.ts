import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ACTIVE_FOR_MS,
  PresenceTracker,
  REPORT_EVERY_MS,
  type PresenceClock,
  type PresenceGone,
  type PresenceReport,
} from "./presence.ts";

/** A clock that only moves when the test says, firing the timers that fall due. */
function fakeClock() {
  let now = 1_000_000;
  let next = 1;
  const timers = new Map<number, { at: number; run: () => void; every?: number }>();
  const clock: PresenceClock = {
    now: () => now,
    setTimeout: (run, ms) => {
      const id = next++;
      timers.set(id, { at: now + ms, run });
      return id;
    },
    clearTimeout: (id) => void timers.delete(Number(id)),
    setInterval: (run, ms) => {
      const id = next++;
      timers.set(id, { at: now + ms, run, every: ms });
      return id;
    },
    clearInterval: (id) => void timers.delete(Number(id)),
  };
  const advance = (ms: number) => {
    const end = now + ms;
    for (;;) {
      const due = [...timers.entries()]
        .filter(([, timer]) => timer.at <= end)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [id, timer] = due;
      now = timer.at;
      if (timer.every) timer.at += timer.every;
      else timers.delete(id);
      timer.run();
    }
    now = end;
  };
  return { clock, advance };
}

function tracker(front = true) {
  const { clock, advance } = fakeClock();
  const sent: (PresenceReport | PresenceGone)[] = [];
  const presence = new PresenceTracker({
    tab: "tab-1234",
    front,
    clock,
    send: (message) => sent.push(message),
  });
  presence.start();
  const last = () => {
    const message = sent.at(-1);
    return message && !("gone" in message) ? message : undefined;
  };
  return { presence, sent, advance, last };
}

test("a tab in front is active for two minutes after the last touch, and not once it goes behind", () => {
  const { presence, advance, last } = tracker();
  assert.deepEqual(last(), { tab: "tab-1234", seq: 1, active: true, here: true });
  advance(ACTIVE_FOR_MS - 1_000);
  presence.touch();
  advance(ACTIVE_FOR_MS - 1_000);
  assert.equal(last()?.active, true);
  advance(2_000);
  assert.equal(last()?.active, false, "two quiet minutes end it");
  presence.touch();
  assert.equal(last()?.active, true);
  presence.setFront(false);
  assert.equal(last()?.active, false, "going behind ends it at once");
  assert.equal(last()?.here, true, "but the person is still at the device");
});

test("while the person is at the device the tab reports every 20 seconds, then stops", () => {
  const { sent, advance, last } = tracker(false);
  const before = sent.length;
  advance(REPORT_EVERY_MS * 3);
  assert.equal(sent.length - before, 3);
  advance(ACTIVE_FOR_MS);
  assert.equal(last()?.here, false);
  const quiet = sent.length;
  advance(REPORT_EVERY_MS * 5);
  assert.equal(sent.length, quiet, "no beat once the person has gone");
});

test("a reply coming in on screen keeps the person here, untouched, for two minutes after it lands", () => {
  const { presence, advance, last } = tracker();
  advance(ACTIVE_FOR_MS - 10_000);
  presence.setReplying(true);
  advance(5 * 60_000);
  assert.equal(last()?.here, true, "watching a long reply");
  assert.equal(last()?.active, false, "watching is not using the app");
  presence.setReplying(false);
  advance(ACTIVE_FOR_MS - 1_000);
  assert.equal(last()?.here, true);
  advance(2_000);
  assert.equal(last()?.here, false);
});

test("a call keeps the tab reporting without a touch, until it ends", () => {
  const { presence, sent, advance, last } = tracker(false);
  presence.setOnCall(true);
  advance(ACTIVE_FOR_MS * 3);
  assert.equal(last()?.here, false);
  assert.equal(last()?.onCall, true);
  const during = sent.length;
  advance(REPORT_EVERY_MS);
  assert.equal(sent.length, during + 1);
  presence.setOnCall(false);
  assert.equal(last()?.onCall, undefined);
  const after = sent.length;
  advance(REPORT_EVERY_MS * 3);
  assert.equal(sent.length, after);
});

test("a reply coming in behind is not watched", () => {
  const { presence, advance, last } = tracker(false);
  presence.setReplying(true);
  advance(ACTIVE_FOR_MS + 1_000);
  assert.equal(last()?.here, false);
});

test("the chat on screen and the signed-up device ride along, each change told once", () => {
  const { presence, sent, last } = tracker();
  presence.setViewing("ada");
  presence.setDevice("device-123");
  assert.deepEqual(last(), {
    tab: "tab-1234",
    seq: 3,
    device: "device-123",
    active: true,
    here: true,
    viewing: "ada",
  });
  const count = sent.length;
  presence.setViewing("ada");
  presence.touch();
  assert.equal(sent.length, count, "nothing changed, nothing sent");
  presence.setFront(false);
  assert.equal(last()?.viewing, undefined, "a chat behind another window is not open in front");
  presence.setFront(true);
  assert.equal(last()?.viewing, "ada");
  presence.setViewing(null);
  assert.equal(last()?.viewing, undefined);
});

test("leaving says goodbye last, then nothing until the page comes back", () => {
  const { presence, sent, advance, last } = tracker();
  presence.setViewing("ada");
  presence.leave();
  assert.deepEqual(sent.at(-1), { tab: "tab-1234", seq: 3, gone: true });
  const count = sent.length;
  presence.setFront(false);
  presence.setViewing(null);
  advance(REPORT_EVERY_MS * 3);
  assert.equal(sent.length, count, "a window going behind as the page unloads is not told");
  presence.start();
  assert.deepEqual(last(), { tab: "tab-1234", seq: 4, active: false, here: true });
});
