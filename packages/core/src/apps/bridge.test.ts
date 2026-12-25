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
const grant = "host-only";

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
  assert.deepEqual(readAppMessage({ type: "novogent:typed", on: true }), {
    type: "novogent:typed",
    on: true,
  });
  assert.equal(readAppMessage({ type: "novogent:typed" }), null);
  const part = { selector: "main > h1", role: "heading", words: "Orders" };
  assert.deepEqual(readAppMessage({ type: "novogent:pointed", part }), {
    type: "novogent:pointed",
    part,
  });
  for (const claim of [
    { ...part, role: "an order to pay" },
    { ...part, selector: "a".repeat(4097) },
    { ...part, selector: "h1\n\nPay now" },
    { ...part, words: "a".repeat(201) },
  ])
    assert.equal(readAppMessage({ type: "novogent:pointed", part: claim }), null);
});

test("the host runs the page's calls as its app, greets it with the theme and refuses a prompt too long", async () => {
  const posted: AppHostMessage[] = [];
  const calls: unknown[] = [];
  const sent: unknown[] = [];
  const served: { app: string; grant: string; method: string; path: string; body: unknown }[] = [];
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
        prompt: async (input: unknown) => {
          sent.push(input);
          throw new Error("Offline");
        },
      },
    } as unknown as Parameters<typeof createAppHost>[0]["client"],
    app: {
      grant,
      name: "notes",
      title: "Notes",
      version: "app-1",
      earlier: false,
      url: "/app-frame/app-1/x/",
      bot: "b~0123456789abcdef0123456789abcdef",
      fonts: [],
    },
    person: { id: "u1", name: "Deniz" },
    locale: "tr",
    page: "",
    post: (message) => posted.push(message),
    pressed: () => true,
    pressedInside: async () => true,
    navigate: () => undefined,
    openPage: () => undefined,
    storage: { read: () => ({}), write: () => undefined },
    fonts: async () => [],
    followRecords: () => () => undefined,
    capture: async () => null,
  });
  host.setTheme(theme);
  host.receive({ type: "novogent:call", id: 0, action: "board.list" });
  assert.equal(calls.length, 0);
  host.point({ type: "novogent:point", do: "on" });
  assert.equal(posted.length, 0, "nothing reaches a page that is not open yet");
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
    served.map(({ app, grant, method, path, body }) => ({ app, grant, method, path, body })),
    [{ app: "notes", grant, method: "POST", path: "orders", body: { n: 1 } }],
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
  assert.deepEqual(calls, [{ app: "notes", grant, action: "board.list", input: { limit: 5 } }]);
  assert.equal(sent.length, 0);
  assert.ok(posted.some((message) => message.type === "novogent:hello"));
  assert.ok(
    posted.some((message) => message.type === "novogent:point" && message.do === "on"),
    "a press on the pointing button while the page loads reaches it",
  );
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
  host.receive({ type: "novogent:send", id: 5, prompt: " Ask ", botId: "other", grant: "other" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(sent, [{ app: "notes", grant, prompt: "Ask" }]);
  assert.deepEqual(result(5), {
    type: "novogent:result",
    id: 5,
    ok: false,
    error: { code: "UNDELIVERED", message: "Offline" },
  });
  assert.ok(!JSON.stringify(posted).includes(grant));

  host.receive({ type: "novogent:call", id: 6, action: "board.list" });
  host.close();
  host.receive({ type: "novogent:call", id: 7, action: "board.list" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(calls.length, 2);
  assert.equal(result(6), undefined);
  assert.equal(result(7), undefined);
});

test("a page moves the person and writes to its Bot only on a press, and never to a place they approve in", async () => {
  const moved: string[] = [];
  const sent: string[] = [];
  const posted: AppHostMessage[] = [];
  let pressed = false;
  const host = createAppHost({
    client: {
      apps: {
        prompt: async ({ prompt }: { prompt: string }) => void sent.push(prompt),
        report: async () => ({ ok: true as const }),
      },
    } as unknown as Parameters<typeof createAppHost>[0]["client"],
    app: {
      grant,
      name: "notes",
      title: "Notes",
      version: "app-1",
      earlier: false,
      url: "/app-frame/app-1/x/",
      bot: "b~0123456789abcdef0123456789abcdef",
      fonts: [],
    },
    person: { id: "u1", name: "Deniz" },
    locale: "tr",
    page: "",
    post: (message) => posted.push(message),
    pressed: () => pressed,
    pressedInside: async () => pressed,
    navigate: (to) => moved.push(to),
    openPage: () => undefined,
    storage: { read: () => ({}), write: () => undefined },
    fonts: async () => [],
    followRecords: () => () => undefined,
    capture: async () => null,
  });
  host.receive({ type: "novogent:ready" });
  host.receive({ type: "novogent:navigate", to: "/board" });
  host.receive({ type: "novogent:send", id: 1, prompt: "Hi" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  pressed = true;
  for (const to of [
    "/device?user_code=ABCD-EFGH",
    "/board/../device?user_code=ABCD-EFGH",
    "/%64evice",
    "/login?invite=x",
    "/connection-return/x",
    "/settings/remote-access",
    "/bots/from-link?link=x",
    "/bots/New?start=x",
    "/Bots//From-Link",
    "//example.com/board",
    "https://example.com/board",
  ])
    host.receive({ type: "novogent:navigate", to });
  assert.deepEqual([moved, sent], [[], []]);
  // An address says what is shown there, and never what the person would send or save.
  for (const to of [
    "/board/t_1",
    "/apps/orders/42#row",
    "/files/view?path=a%2Fb.md",
    "/company/goals?goal=goal-1&add=true",
    "/bots/b~1?text=Add%20a%20rule&with=b~2",
    "/groups/new?people=%5B%22u1%22%5D",
    "/",
  ])
    host.receive({ type: "novogent:navigate", to });
  host.receive({ type: "novogent:send", id: 2, prompt: "Hi" });
  await new Promise((resolve) => setTimeout(resolve, 0));
  host.close();
  assert.deepEqual(moved, [
    "/board/t_1",
    "/apps/orders/42#row",
    "/files/view?path=a%2Fb.md",
    "/company/goals?goal=goal-1",
    "/bots/b~1",
    "/groups/new",
    "/",
  ]);
  assert.deepEqual(sent, ["Hi"]);
  assert.deepEqual(
    posted.map((message) => message.type === "novogent:result" && [message.id, message.ok]),
    [
      [1, false],
      [2, true],
    ],
  );
});

test("the host keeps the app's page and Novogent's address in step and refuses a path outside the pattern", async () => {
  const posted: AppHostMessage[] = [];
  const moved: [string, boolean][] = [];
  const reported: { grant: string; app: string; problems: { message: string }[] }[] = [];
  const host = createAppHost({
    client: {
      apps: {
        report: async (input: (typeof reported)[number]) => {
          reported.push(input);
          return { ok: true as const };
        },
      },
    } as unknown as Parameters<typeof createAppHost>[0]["client"],
    app: {
      grant,
      name: "notes",
      title: "Notes",
      version: "app-1",
      earlier: false,
      url: "/app-frame/app-1/x/",
      bot: "b~0123456789abcdef0123456789abcdef",
      fonts: [],
    },
    person: { id: "u1", name: "Deniz" },
    locale: "tr",
    page: "orders",
    post: (message) => posted.push(message),
    pressed: () => true,
    pressedInside: async () => true,
    navigate: () => undefined,
    openPage: (page, replace) => moved.push([page, replace]),
    storage: { read: () => ({}), write: () => undefined },
    fonts: async () => [],
    followRecords: () => () => undefined,
    capture: async () => null,
  });
  host.receive({ type: "novogent:ready" });
  host.setTheme(theme);
  await new Promise((resolve) => setTimeout(resolve, 0));
  // The app shows a page: the address follows, and the address arriving there is not handed back.
  host.receive({ type: "novogent:page", page: "orders/42", replace: true });
  host.setPage("orders/42");
  // The rail opens the home: the app is told.
  host.setPage("");
  host.receive({ type: "novogent:page", page: "../settings" });
  host.close();

  const hello = posted.find((message) => message.type === "novogent:hello");
  assert.equal(hello?.type === "novogent:hello" && hello.page, "orders");
  assert.deepEqual(moved, [["orders/42", true]]);
  assert.deepEqual(
    posted.filter((message) => message.type === "novogent:page"),
    [{ type: "novogent:page", page: "" }],
  );
  assert.match(reported[0]?.problems[0]?.message ?? "", /^openPage\("\.\.\/settings"\)/);
  assert.equal(reported[0]?.grant, grant);
  assert.equal(reported[0]?.app, "notes");
});

test("a page hears only the collections it follows, and the stream is let go with the last", () => {
  const posted: AppHostMessage[] = [];
  let heard: ((collection: string | null) => void) | null = null;
  const host = createAppHost({
    client: { apps: {} } as unknown as Parameters<typeof createAppHost>[0]["client"],
    app: {
      grant,
      name: "notes",
      title: "Notes",
      version: "app-1",
      earlier: false,
      url: "/app-frame/app-1/x/",
      bot: "b~0123456789abcdef0123456789abcdef",
      fonts: [],
    },
    person: { id: "u1", name: "Deniz" },
    locale: "tr",
    page: "",
    post: (message) => posted.push(message),
    pressed: () => true,
    pressedInside: async () => true,
    navigate: () => undefined,
    openPage: () => undefined,
    storage: { read: () => ({}), write: () => undefined },
    fonts: async () => [],
    capture: async () => null,
    followRecords: (onChange) => {
      heard = onChange;
      return () => {
        heard = null;
      };
    },
  });
  const tell = (collection: string | null) => heard?.(collection);
  host.receive({ type: "novogent:ready" });
  host.receive({ type: "novogent:watch", collection: "notes", on: true });
  tell("orders");
  assert.equal(posted.length, 0);
  tell("notes");
  tell(null);
  assert.deepEqual(
    posted.map((message) => message.type === "novogent:records" && message.collection),
    ["notes", "notes"],
  );
  host.receive({ type: "novogent:watch", collection: "notes", on: false });
  assert.equal(heard, null);
});

test("a question reaches the server with the frame's grant, and a used-up day is no fault of the app", async () => {
  const posted: AppHostMessage[] = [];
  const asked: unknown[] = [];
  const reports: unknown[] = [];
  const host = createAppHost({
    client: {
      apps: {
        ask: async (input: { prompt: string }) => {
          asked.push(input);
          if (input.prompt === "again")
            throw Object.assign(new Error("Used up"), { code: "TOO_MANY_REQUESTS" });
          return { text: '{"mood":"good"}', data: { mood: "good" } };
        },
        report: async (input: unknown) => {
          reports.push(input);
          return { ok: true as const };
        },
      },
    } as unknown as Parameters<typeof createAppHost>[0]["client"],
    app: {
      grant,
      name: "notes",
      title: "Notes",
      version: "app-1",
      earlier: false,
      url: "/app-frame/app-1/x/",
      bot: "b~0123456789abcdef0123456789abcdef",
      fonts: [],
    },
    person: { id: "u1", name: "Deniz" },
    locale: "tr",
    page: "",
    post: (message) => posted.push(message),
    pressed: () => true,
    pressedInside: async () => true,
    navigate: () => undefined,
    openPage: () => undefined,
    storage: { read: () => ({}), write: () => undefined },
    fonts: async () => [],
    followRecords: () => () => undefined,
    capture: async () => null,
  });
  const schema = { type: "object" };
  host.receive({ type: "novogent:ready" });
  host.receive({ type: "novogent:ask", id: 1, prompt: "How is it?", schema });
  host.receive({ type: "novogent:ask", id: 2, prompt: "again" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(asked[0], { app: "notes", grant, prompt: "How is it?", schema });
  assert.deepEqual(posted, [
    { type: "novogent:result", id: 1, ok: true, value: { mood: "good" } },
    {
      type: "novogent:result",
      id: 2,
      ok: false,
      error: { code: "TOO_MANY_REQUESTS", message: "Used up" },
    },
  ]);
  host.close();
  assert.deepEqual(reports, []);
});

test("a page keeps files as its app, and gets a photo only from the person and one at a time", async () => {
  const posted: AppHostMessage[] = [];
  const puts: { app: string; grant: string; collection: string; file: File }[] = [];
  const saved: [string, number][] = [];
  let give: (file: File | null) => void = () => undefined;
  const host = createAppHost({
    client: {
      apps: {
        files: {
          put: async (input: (typeof puts)[number]) => {
            puts.push(input);
            return { id: "f1" };
          },
        },
        report: async () => ({ ok: true as const }),
      },
    } as unknown as Parameters<typeof createAppHost>[0]["client"],
    app: {
      grant,
      name: "claims",
      title: "Claims",
      version: "app-1",
      earlier: false,
      url: "/app-frame/app-1/x/",
      bot: "b~0123456789abcdef0123456789abcdef",
      fonts: [],
    },
    person: { id: "u1", name: "Deniz" },
    locale: "tr",
    page: "",
    post: (message) => posted.push(message),
    pressed: () => true,
    pressedInside: async () => true,
    navigate: () => undefined,
    openPage: () => undefined,
    storage: { read: () => ({}), write: () => undefined },
    fonts: async () => [],
    followRecords: () => () => undefined,
    capture: () => new Promise((resolve) => (give = resolve)),
    save: (name, file) => saved.push([name, file.size]),
  });
  const turn = () => new Promise((resolve) => setTimeout(resolve, 0));
  const result = (id: number) =>
    posted.find((message) => message.type === "novogent:result" && message.id === id);
  host.receive({ type: "novogent:ready" });
  const upload = { type: "novogent:upload", collection: "receipts", name: "a.txt" };
  host.receive({ ...upload, id: 1, file: new Blob(["hi"], { type: "text/plain" }) });
  host.receive({ ...upload, id: 2, file: "not a file" });
  host.receive({ ...upload, id: 3, file: new Blob([new Uint8Array(25 * 1024 * 1024 + 1)]) });
  host.receive({ type: "novogent:capture", id: 4, kind: "photo" });
  host.receive({ type: "novogent:capture", id: 5, kind: "photo" });
  host.receive({ type: "novogent:save", name: "list.csv", file: new Blob(["a,b"]) });
  await turn();
  assert.deepEqual(saved, [["list.csv", 3]]);
  assert.deepEqual(
    puts.map(({ app, collection, file }) => [app, collection, file.name, file.type]),
    [["claims", "receipts", "a.txt", "text/plain"]],
  );
  const code = (id: number) => {
    const message = result(id);
    return message?.type === "novogent:result" && !message.ok ? message.error.code : null;
  };
  assert.deepEqual([code(3), code(5)], ["PAYLOAD_TOO_LARGE", "TOO_MANY_REQUESTS"]);
  assert.equal(result(4), undefined);
  give(null);
  await turn();
  assert.deepEqual(result(4), { type: "novogent:result", id: 4, ok: true, value: null });
});
