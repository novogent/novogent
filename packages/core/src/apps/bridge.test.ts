import assert from "node:assert/strict";
import { test } from "node:test";

import { FRAME_COLORS } from "@novogent/tokens/page";

import type { FrameTheme } from "../chat/frame.ts";
import { createAppHost, readAppMessage, type AppHostMessage } from "./bridge.ts";

const theme: FrameTheme = {
  scheme: "light",
  colors: Object.fromEntries(
    Object.keys(FRAME_COLORS).map((name) => [name, "white"]),
  ) as FrameTheme["colors"],
};

test("the bridge reads its own messages and drops anything else a page posts", () => {
  assert.deepEqual(readAppMessage('{"type":"novogent:call","id":1,"action":"board.list"}'), {
    type: "novogent:call",
    id: 1,
    action: "board.list",
    input: undefined,
  });
  assert.equal(readAppMessage({ type: "novogent:call", id: "1", action: "board.list" }), null);
  assert.equal(readAppMessage({ type: "novogent:storage", key: "k", value: 3 }), null);
  assert.equal(readAppMessage("not json"), null);
});

test("the host runs the page's calls as its app, greets it with the theme and refuses a prompt too long", async () => {
  const posted: AppHostMessage[] = [];
  const calls: unknown[] = [];
  const sent: unknown[] = [];
  const served: { app: string; method: string; path: string; body: unknown }[] = [];
  const host = createAppHost({
    client: {
      apps: {
        call: async (input: unknown) => {
          calls.push(input);
          return { result: ["card"] };
        },
        backend: async (input: (typeof served)[number]) => {
          served.push(input);
          return { status: 201, body: { id: 7 } };
        },
        report: async () => ({ ok: true as const }),
      },
      bots: {
        send: async (input: unknown) => {
          sent.push(input);
          return {};
        },
      },
    } as unknown as Parameters<typeof createAppHost>[0]["client"],
    app: {
      name: "notes",
      title: "Notes",
      version: "app-1",
      url: "/app-frame/app-1/x/",
      bot: "ada",
    },
    person: { id: "u1", name: "Deniz" },
    locale: "tr",
    post: (message) => posted.push(message),
    navigate: () => undefined,
    storage: { read: () => ({}), write: () => undefined },
    fonts: async () => [],
  });
  host.setTheme(theme);
  host.receive({ type: "novogent:ready" });
  host.receive({ type: "novogent:call", id: 1, action: "board.list", input: { limit: 5 } });
  host.receive({ type: "novogent:send", id: 2, prompt: "x".repeat(441) });
  host.receive({
    type: "novogent:backend",
    id: 3,
    method: "post",
    path: "/orders",
    body: { n: 1 },
  });
  host.receive({ type: "novogent:backend", id: 4, method: "TRACE", path: "orders" });
  await new Promise((resolve) => setTimeout(resolve, 0));

  // The server part is reached as the app's own, and a request its schema refuses never leaves.
  assert.deepEqual(
    served.map(({ app, method, path, body }) => ({ app, method, path, body })),
    [{ app: "notes", method: "POST", path: "orders", body: { n: 1 } }],
  );
  const result = (id: number) =>
    posted.find((message) => message.type === "novogent:result" && message.id === id);
  assert.deepEqual(result(3), {
    type: "novogent:result",
    id: 3,
    ok: true,
    value: { status: 201, body: { id: 7 } },
  });
  const refused = result(4);
  assert.ok(refused?.type === "novogent:result" && !refused.ok);
  assert.deepEqual(calls, [{ app: "notes", action: "board.list", input: { limit: 5 } }]);
  assert.equal(sent.length, 0);
  assert.ok(posted.some((message) => message.type === "novogent:hello"));
  assert.deepEqual(
    posted.filter((message) => message.type === "novogent:result" && message.id < 3),
    [
      {
        type: "novogent:result",
        id: 2,
        ok: false,
        error: { code: "BAD_REQUEST", message: "A prompt holds at most 440 characters." },
      },
      { type: "novogent:result", id: 1, ok: true, value: ["card"] },
    ],
  );
  host.close();
});
