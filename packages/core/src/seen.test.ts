import assert from "node:assert/strict";
import { test } from "node:test";

import type { AppRouterClient } from "@novogent/api/routers/index";
import { MARKED_UNREAD, type SeenMarks } from "@novogent/api/schemas/seen";

import { restartLive } from "./live-feed.ts";
import { mergeMarks, SeenStore } from "./seen.ts";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A server that sends `first` with the stream and records what is written, or refuses it. */
function server(first: SeenMarks, refuses = false) {
  const written: unknown[] = [];
  const answer = async (call: unknown) => {
    written.push(call);
    if (refuses) throw new Error("refused");
  };
  const client = {
    live: {
      watch: async (_input: undefined, { signal }: { signal: AbortSignal }) =>
        (async function* () {
          yield { type: "seen", marks: first };
          await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve()));
        })(),
    },
    seen: { read: answer, unread: answer },
  } as unknown as AppRouterClient;
  return { client, written };
}

test("a chat marked as unread stays so until it is read again, in the order it was done", async (t) => {
  const { client, written } = server({ ada: 5 });
  const store = new SeenStore(client);
  t.after(store.subscribe(() => undefined));
  await tick();
  assert.deepEqual(store.current(), { ada: 5 });

  store.read("ada", 5);
  store.meet([
    { chat: "ada", at: 9 },
    { chat: "bora", at: 3 },
  ]);
  await store.unread("ada");
  assert.deepEqual(store.current(), { ada: MARKED_UNREAD, bora: 3 });
  store.read("ada", 5);
  await tick();
  assert.deepEqual(store.current(), { ada: 5, bora: 3 });
  assert.deepEqual(written, [
    { marks: [{ chat: "bora", at: 3 }], met: true },
    { chat: "ada" },
    { marks: [{ chat: "ada", at: 5 }] },
  ]);
});

test("a mark the server refuses comes off again", async (t) => {
  const { client } = server({ ada: 5 }, true);
  const store = new SeenStore(client);
  t.after(store.subscribe(() => undefined));
  await tick();
  await assert.rejects(store.unread("ada"));
  assert.deepEqual(store.current(), { ada: 5 });
});

test("what was read while the server was away reaches it once it is back", async (t) => {
  const { client, written } = server({ ada: 5 });
  const { read } = client.seen;
  const store = new SeenStore(client);
  t.after(store.subscribe(() => undefined));
  await tick();
  client.seen.read = (() => Promise.reject(new Error("away"))) as unknown as typeof read;
  store.read("ada", 9);
  await tick();
  assert.deepEqual([store.current(), written], [{ ada: 9 }, []]);

  client.seen.read = read;
  restartLive(client);
  await tick();
  await tick();
  assert.deepEqual(written, [{ marks: [{ chat: "ada", at: 9 }] }]);
});

test("this device's marks only move the server's forward, except one set by hand", () => {
  const own = new Map([
    ["ada", 3],
    ["bora", MARKED_UNREAD],
  ]);
  assert.deepEqual(mergeMarks({ ada: 7, bora: 7 }, own), { ada: 7, bora: MARKED_UNREAD });
});
