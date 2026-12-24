import assert from "node:assert/strict";
import { test } from "node:test";

import type { AppRouterClient } from "@novogent/api/routers/index";
import type { LiveEvent } from "@novogent/api/schemas/live";

import { followLive, restartLive, type LiveSignal } from "./live-feed.ts";

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

/** A client whose live stream yields what `send` pushes and ends on `drop`; it counts the streams. */
function fakeClient() {
  let push: ((event: LiveEvent | null) => void) | null = null;
  const state = { opened: 0, open: 0 };
  const client = {
    live: {
      watch: async (_input: undefined, { signal }: { signal: AbortSignal }) => {
        state.opened += 1;
        state.open += 1;
        const queue: (LiveEvent | null)[] = [];
        let wake: (() => void) | null = null;
        push = (event) => {
          queue.push(event);
          wake?.();
        };
        signal.addEventListener("abort", () => wake?.());
        return (async function* () {
          try {
            while (!signal.aborted) {
              const next = queue.shift();
              if (next === null) throw new Error("dropped");
              if (next) yield next;
              else await new Promise<void>((resolve) => (wake = resolve));
            }
          } finally {
            state.open -= 1;
          }
        })();
      },
    },
  } as unknown as AppRouterClient;
  return { client, state, send: (event: LiveEvent) => push?.(event), drop: () => push?.(null) };
}

const roster = (status: "ready" | "unreachable"): LiveEvent => ({
  type: "roster",
  roster: {
    status,
    bots: [],
    sections: [],
    canSort: false,
    primaryId: null,
    canMake: true,
    owner: true,
  },
});

test("every follower of one client shares one stream and hears what it carries", async () => {
  const { client, state, send } = fakeClient();
  const first: LiveSignal["type"][] = [];
  const second: LiveSignal["type"][] = [];
  const leaveFirst = followLive(client, (signal) => first.push(signal.type));
  const leaveSecond = followLive(client, (signal) => second.push(signal.type));
  await tick(5);
  assert.equal(state.opened, 1, "one stream for both followers");
  assert.deepEqual(first, ["open"]);

  send({ type: "company", topic: "budget" });
  send(roster("ready"));
  await tick(5);
  assert.deepEqual(first, ["open", "company", "roster"]);
  assert.deepEqual(second, ["open", "company", "roster"]);

  leaveFirst();
  send({ type: "company", topic: "board" });
  await tick(5);
  assert.equal(first.length, 3, "a follower that left hears nothing more");
  assert.equal(state.open, 1, "the stream stays while a follower remains");

  leaveSecond();
  await tick(5);
  assert.equal(state.open, 0, "the last follower closes the stream");
});

test("a follower that joins later hears where the stream stands and the newest state first", async () => {
  const { client, send } = fakeClient();
  const leave = followLive(client, () => undefined);
  await tick(5);
  send(roster("unreachable"));
  send(roster("ready"));
  send({ type: "groups", groups: { status: "ready", groups: [] } });
  send({ type: "company", topic: "goals" });
  send({ type: "proof", id: "4b1f6f0e-8a43-4f0e-9d3c-0c8f2f1f7a11" });
  await tick(5);

  const heard: [LiveSignal, boolean][] = [];
  const leaveLate = followLive(client, (signal, replayed) => heard.push([signal, replayed]));
  assert.deepEqual(
    heard.map(([signal, replayed]) => [signal.type, replayed]),
    [
      ["open", true],
      ["roster", true],
      ["groups", true],
    ],
    "no company topic and no page waiting to be drawn is replayed",
  );
  assert.equal(heard[1]?.[0].type === "roster" && heard[1][0].roster.status, "ready");
  leaveLate();
  leave();
});

test("a dropped stream tells its followers, and a restart connects again at once", async () => {
  const { client, state, drop } = fakeClient();
  const heard: LiveSignal["type"][] = [];
  const leave = followLive(client, (signal) => heard.push(signal.type));
  await tick(5);
  drop();
  await tick(5);
  assert.deepEqual(heard, ["open", "drop"]);
  assert.equal(state.open, 0);

  // The pause after a first drop is about a second; the restart does not wait for it.
  restartLive(client);
  await tick(20);
  assert.equal(state.opened, 2);
  assert.deepEqual(heard, ["open", "drop", "open"]);
  leave();
});

test("a follower after the last one left opens a new stream", async () => {
  const { client, state } = fakeClient();
  followLive(client, () => undefined)();
  await tick(5);
  const leave = followLive(client, () => undefined);
  await tick(5);
  assert.equal(state.open, 1);
  leave();
  await tick(5);
  assert.equal(state.open, 0);
});
