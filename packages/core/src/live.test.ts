import assert from "node:assert/strict";
import { test } from "node:test";

import { isNotFound, keepLive, wakeLiveStreams, watchSilence } from "./live.ts";

test("unknown and retired Bot links stop reconnecting, offline homes do not", () => {
  assert.equal(isNotFound({ code: "NOT_FOUND" }), true);
  assert.equal(isNotFound({ code: "GONE" }), true);
  assert.equal(isNotFound({ code: "SERVICE_UNAVAILABLE" }), false);
});

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

test("a dropped stream reports the drop and connects again after a pause", async () => {
  const controller = new AbortController();
  let sessions = 0;
  let drops = 0;
  const done = keepLive(
    controller.signal,
    async () => {
      sessions += 1;
      if (sessions === 2) controller.abort();
      throw new Error("dropped");
    },
    {
      dropped: () => {
        drops += 1;
        setTimeout(() => wakeLiveStreams(false), 5);
      },
    },
  );
  await done;
  assert.equal(sessions, 2);
  assert.equal(drops, 1, "the abort during the second session is not a drop");
});

test("a wake ends the pause at once, and a restart wake starts an open stream over without a drop", async () => {
  const controller = new AbortController();
  const opened: number[] = [];
  let drops = 0;
  let sessions = 0;
  const running = keepLive(
    controller.signal,
    async ({ signal, opened: open }) => {
      sessions += 1;
      opened.push(Date.now());
      if (sessions === 1) throw new Error("refused");
      open();
      // An open stream that never errors on its own, like one whose connection died silently.
      await new Promise((_, reject) =>
        signal.addEventListener("abort", () => reject(new Error("aborted"))),
      );
    },
    { dropped: () => void (drops += 1) },
  );
  await tick(10);
  assert.equal(sessions, 1, "the first refusal waits out a pause of about a second");
  wakeLiveStreams(false);
  await tick(10);
  assert.equal(sessions, 2, "coming online connects at once");
  wakeLiveStreams(false);
  await tick(10);
  assert.equal(sessions, 2, "a plain wake leaves an open stream alone");
  wakeLiveStreams(true);
  await tick(10);
  assert.equal(sessions, 3, "a restart wake opens the stream again");
  assert.equal(drops, 1, "only the refusal counted as a drop");
  controller.abort();
  await running;
});

test("done ends the loop without another attempt", async () => {
  const controller = new AbortController();
  let gone = false;
  let sessions = 0;
  await keepLive(
    controller.signal,
    async () => {
      sessions += 1;
      gone = true;
    },
    { done: () => gone },
  );
  assert.equal(sessions, 1);
});

const sse = (body: ReadableStream<Uint8Array>) =>
  new Response(body, { headers: { "content-type": "text/event-stream" } });

test("a live stream that goes silent errors, so its reader reconnects", async () => {
  const encoder = new TextEncoder();
  let push: (text: string) => void = () => undefined;
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      push = (text) => controller.enqueue(encoder.encode(text));
    },
  });
  const reader = watchSilence(sse(source), 40).body!.getReader();
  push(": keep-alive\n\n");
  assert.equal((await reader.read()).done, false);
  await tick(25);
  push("data: 1\n\n");
  assert.equal((await reader.read()).done, false, "each byte restarts the silence window");
  await assert.rejects(reader.read(), /went silent/);
});

test("other responses pass through untouched", () => {
  const json = new Response("{}", { headers: { "content-type": "application/json" } });
  assert.equal(watchSilence(json, 10), json);
});
