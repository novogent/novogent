import assert from "node:assert/strict";
import { test } from "node:test";

import type { AppRouterClient } from "@novogent/api/routers/index";

import { uploadFile } from "./upload.ts";
import { createUploads } from "./uploads.ts";

/** A server that keeps the bytes it was sent; `drop` cuts the next chunk off after `keep` bytes. */
function fakeServer() {
  const held: number[] = [];
  const calls: string[] = [];
  const faults: { keep: number }[] = [];
  let finished = false;
  const progress = () => ({
    id: "a".repeat(24),
    path: "docs/big.bin",
    size: 0,
    offset: held.length,
  });
  const client = {
    files: {
      upload: {
        start: async () => {
          calls.push("start");
          return progress();
        },
        progress: async () => {
          calls.push("progress");
          return progress();
        },
        chunk: async ({ offset, bytes }: { offset: number; bytes: Blob }) => {
          calls.push(`chunk@${offset}`);
          if (offset !== held.length) {
            throw Object.assign(new Error("elsewhere"), {
              code: "PRECONDITION_FAILED",
              status: 412,
              data: { offset: held.length },
            });
          }
          const data = [...new Uint8Array(await bytes.arrayBuffer())];
          const fault = faults.shift();
          if (fault) {
            held.push(...data.slice(0, fault.keep));
            throw new TypeError("fetch failed");
          }
          held.push(...data);
          return progress();
        },
        finish: async () => {
          calls.push("finish");
          finished = true;
          return {
            path: "docs/big.bin",
            name: "big.bin",
            folder: false,
            size: held.length,
            at: 1,
            items: null,
          };
        },
        cancel: async () => {
          calls.push("cancel");
          return { ok: true };
        },
      },
    },
  } as unknown as AppRouterClient;
  return { client, held, calls, faults, finished: () => finished };
}

const bytes = (size: number) => new Uint8Array(Array.from({ length: size }, (_, i) => i % 251));

test("a file goes in chunks and lands in its folder", async () => {
  const server = fakeServer();
  const file = new Blob([bytes(25)]);
  const sent: number[] = [];
  const entry = await uploadFile({
    client: server.client,
    file,
    parent: "docs",
    name: "big.bin",
    chunkBytes: 10,
    signal: new AbortController().signal,
    onProgress: (at) => sent.push(at),
  });
  assert.deepEqual(sent, [10, 20, 25]);
  assert.deepEqual(server.held, [...bytes(25)]);
  assert.equal(entry.size, 25);
  assert.ok(server.finished());
});

test("after a dropped connection it goes on from where the server stands", async () => {
  const server = fakeServer();
  server.faults.push({ keep: 4 });
  const waiting: boolean[] = [];
  await uploadFile({
    client: server.client,
    file: new Blob([bytes(25)]),
    parent: "docs",
    name: "big.bin",
    chunkBytes: 10,
    signal: new AbortController().signal,
    onWaiting: (state) => waiting.push(state),
    retryMs: [1, 1, 1],
  });
  assert.deepEqual(server.held, [...bytes(25)], "every byte once, in order");
  assert.deepEqual(waiting, [true, false]);
  assert.ok(server.calls.includes("chunk@4"), "the retry asked and resumed at the cut");
});

test("a connection that never comes back fails the upload and drops what the server holds", async () => {
  const server = fakeServer();
  server.faults.push({ keep: 0 }, { keep: 0 }, { keep: 0 });
  await assert.rejects(
    uploadFile({
      client: server.client,
      file: new Blob([bytes(12)]),
      parent: "",
      name: "x.bin",
      chunkBytes: 10,
      signal: new AbortController().signal,
      retryMs: [1, 1],
    }),
  );
  assert.equal(server.calls.at(-1), "cancel");
});

test("a retry after the answer was lost finds the file that landed", async () => {
  const server = fakeServer();
  const { upload } = server.client.files;
  const { finish } = upload;
  let lost = true;
  Object.assign(upload, {
    finish: async (input: { id: string }) => {
      const entry = await finish(input);
      if (lost) throw Object.assign(new Error("no answer"), { status: 408, entry });
      return entry;
    },
  });
  const sending = {
    client: server.client,
    file: new Blob([bytes(5)]),
    parent: "docs",
    name: "big.bin",
    chunkBytes: 10,
    signal: new AbortController().signal,
    retryMs: [],
  };
  let unanswered = "";
  await assert.rejects(uploadFile({ ...sending, onFinishing: (id) => (unanswered = id) }));
  lost = false;
  const entry = await uploadFile({ ...sending, unanswered });
  assert.equal(entry.name, "big.bin");
  assert.equal(server.calls.filter((made) => made === "start").length, 1, "nothing is sent again");
});

test("a cancelled upload stops and is dropped on the server", async () => {
  const server = fakeServer();
  const uploads = createUploads(server.client, 10);
  uploads.add([{ file: new Blob([bytes(30)]), name: "a.bin" }], "");
  uploads.cancel(uploads.snapshot()[0]?.key ?? "");
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(uploads.snapshot()[0]?.state, "cancelled");
  assert.ok(server.calls.includes("cancel"));
});

test("the queue sends files one at a time and tells each that landed", async () => {
  const server = fakeServer();
  const landed: string[] = [];
  const uploads = createUploads(server.client, 100, (entry, parent) =>
    landed.push(`${parent}:${entry.name}`),
  );
  uploads.add(
    [
      { file: new Blob([bytes(5)]), name: "a.bin" },
      { file: new Blob([bytes(5)]), name: "b.bin" },
    ],
    "docs",
  );
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(
    uploads.snapshot().map((item) => item.state),
    ["done", "done"],
  );
  assert.equal(landed.length, 2);
  assert.equal(server.calls.filter((call) => call === "start").length, 2);
});
