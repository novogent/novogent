import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { display, type HermesHub } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { WebSocket, WebSocketServer } from "ws";

import { computerRouter } from "../routers/computer";
import { LIVE_CLOSE } from "../schemas/computer";
import { screenOwner } from "./computer-actions";
import { enrollmentFixture } from "./enrollment.fixtures";
import type { MediaSink, MediaView } from "./media";
import { mediaPort } from "./media-host";
import { locateProfile } from "./profile-dispatch";

async function devices(t: TestContext, hub: HermesHub, tag: number) {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const origin = `http://127.0.0.1:${address.port}`;
  const folder = await mkdtemp(join(tmpdir(), "media-test-"));
  t.after(async () => {
    for (const client of server.clients) client.terminate();
    server.close();
    await rm(folder, { recursive: true, force: true });
  });
  hub.install.home = folder;
  hub.install.bin = join(folder, "gateway");
  const verdict = JSON.stringify({ state: "ready", endpoint: { api_origin: origin } });
  await writeFile(hub.install.bin, `#!/bin/sh\nprintf '%s' '${verdict}'\n`, { mode: 0o700 });
  const tickets = new Map<string, string>();
  const bot = hub.bot("default");
  let holder: string | null = null;
  let expired: string | null = null;
  const lease = () => ({
    holder: holder ? "human" : "agent",
    viewer_hash: holder ? display.viewerHash(holder) : null,
    since: 0,
    epoch: 1,
  });
  bot.call = async (method, params, schema) => {
    assert.equal(params.profile, "default");
    const status = {
      supported: true,
      installed: true,
      missing: [],
      running: true,
      geometry: "1280x720",
      profile_key: "default",
      lease: lease(),
    };
    if (method === "display.status") return schema.parse(status);
    if (method === "display.observe") {
      const id =
        typeof params.viewer_id === "string" && params.viewer_id !== expired
          ? params.viewer_id
          : randomUUID();
      const ticket = randomUUID();
      tickets.set(ticket, id);
      return schema.parse({ ...status, path: "/api/display/ws", viewer_id: id, ticket });
    }
    if (method === "display.lease.acquire") {
      assert.ok(typeof params.viewer_id === "string");
      if (params.viewer_id === expired)
        throw Object.assign(new Error("expired"), { data: { code: "viewer_mismatch" } });
      holder = params.viewer_id;
      return schema.parse({ lease: lease() });
    }
    if (method === "display.lease.release") {
      assert.ok(params.viewer_id === holder);
      holder = null;
      return schema.parse({ lease: lease() });
    }
    throw new Error("Unexpected gateway method");
  };
  const keys: number[] = [];
  const heard: number[] = [];
  const givenBack = Promise.withResolvers<void>();
  hub.api.socket = async (path, query) => {
    assert.equal(query?.bot ?? query?.profile, "default");
    const socket = new WebSocket(origin.replace("http:", "ws:") + path);
    await once(socket, "open");
    return socket;
  };
  server.on("connection", (socket, request) => {
    const url = new URL(request.url ?? "", origin);
    if (url.pathname === "/api/display/ws") {
      const grant = url.searchParams.get("display_ticket") ?? "";
      const id = tickets.get(grant);
      assert.ok(id && tickets.delete(grant));
      socket.on("message", (frame, binary) => {
        if (binary && id === holder) {
          keys.push(Number(String(frame)));
          socket.send(Buffer.alloc(460_000, tag));
        }
      });
      socket.on("close", (code) => {
        if (code === 1000 && id === holder) {
          holder = null;
          givenBack.resolve();
        }
      });
      return;
    }
    socket.on("message", (data, binary) => {
      if (binary) {
        heard.push(Number(String(data)));
        return;
      }
      if (url.pathname.endsWith("/listen")) {
        if (String(data).includes("eos"))
          socket.send(JSON.stringify({ type: "final", transcript: String(tag) }));
      } else {
        socket.send(JSON.stringify({ type: "start", sample_rate: 24000 }));
        socket.send(Buffer.from([tag]));
        socket.send(JSON.stringify({ type: "end" }));
      }
    });
  });
  return {
    keys,
    heard,
    givenBack: givenBack.promise,
    holding: () => holder !== null,
    expire() {
      assert.ok(holder);
      expired = holder;
      holder = null;
    },
  };
}

async function pair(t: TestContext) {
  const { db, owner, installations, connect, roster, second } = await enrollmentFixture(t);
  const first = await installations.resolve();
  const left = await devices(t, first, 1);
  const right = await devices(t, second, 2);
  const remote = connect();
  const id = await installations.attachRemote(remote);
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id);
  const context = {
    db,
    session: owner,
    installations,
    hermes: installations.resolve,
    trustedOrigins: [],
  };
  const viewer = randomUUID();
  const open = async (botId: string, kind: "voice" | "screen", sink: MediaSink) => {
    const bound = await locateProfile(context, botId);
    const principal = screenOwner(botId, owner.user.id, { session: owner.session.id });
    const view: MediaView =
      kind === "voice" ? { kind, owner: principal, words: [] } : { kind, owner: principal, viewer };
    return bound.kind === "local"
      ? mediaPort(bound.hub, bound.bot.profile.name, view, sink, new AbortController().signal)
      : bound.home.openMedia(bound.bot, view, sink);
  };
  return {
    left,
    right,
    context,
    open,
    viewer,
    a: a.id,
    b: b.id,
    disconnect: () => installations.disconnect(id),
  };
}

test("an expired viewer is replaced on its own gateway and never reused by a different session", async (t) => {
  const { right, left, context, viewer, b, disconnect } = await pair(t);
  const take = () => call(computerRouter.takeOver, { botId: b, viewer }, { context });
  await take();
  right.expire();
  const stranger = {
    ...context,
    session: { ...context.session, session: { ...context.session.session, id: randomUUID() } },
  };
  await assert.rejects(
    call(computerRouter.takeOver, { botId: b, viewer }, { context: stranger }),
    (error) => error instanceof ORPCError && error.code === "FORBIDDEN",
  );
  assert.ok(!left.holding() && !right.holding());
  const status = await take();
  assert.ok(status.availability === "available" && status.control === "you");
  assert.ok(!left.holding() && right.holding());
  await disconnect();
});

test(
  "two live screens isolate viewer ownership, frame boundaries, keyboard input and clean release",
  { timeout: 15000 },
  async (t) => {
    const { left, right, context, open, viewer, a, b, disconnect } = await pair(t);
    const act = async (botId: string) => {
      const screen = await call(computerRouter.takeOver, { botId, viewer }, { context });
      assert.ok(screen.availability === "available" && screen.control === "you");
      const frame = Promise.withResolvers<void>();
      const closed = Promise.withResolvers<number>();
      const port = await open(botId, "screen", {
        send: (data) => {
          assert.ok(data instanceof Uint8Array);
          assert.equal(data.length, 460_000);
          assert.ok(data.every((value) => value === (botId === a ? 1 : 2)));
          frame.resolve();
        },
        end: (code) => closed.resolve(code),
      });
      port.write(Buffer.from(botId === a ? "17" : "23"));
      return { port, frame: frame.promise, closed: closed.promise };
    };
    const [main, other] = await Promise.all([act(a), act(b)]);
    await Promise.all([main.frame, other.frame]);
    assert.deepEqual(left.keys, [17]);
    assert.deepEqual(right.keys, [23]);
    const stranger = {
      ...context,
      session: { ...context.session, session: { ...context.session.session, id: randomUUID() } },
    };
    await assert.rejects(
      call(computerRouter.takeOver, { botId: b, viewer }, { context: stranger }),
      (e) => e instanceof ORPCError && e.code === "FORBIDDEN",
    );
    other.port.close(true);
    await right.givenBack;
    assert.ok(left.holding() && !right.holding());
    await disconnect();
    assert.ok(left.holding());
    main.port.close(true);
    await left.givenBack;
  },
);

test(
  "simultaneous microphones and playback use their own home, and late blocks after revocation are dropped",
  { timeout: 15000 },
  async (t) => {
    const { left, right, open, a, b, disconnect } = await pair(t);
    const act = async (botId: string) => {
      const heard = Promise.withResolvers<string>();
      const audio = Promise.withResolvers<number>();
      const closed = Promise.withResolvers<number>();
      const port = await open(botId, "voice", {
        send: (frame) => {
          if (frame instanceof Uint8Array) audio.resolve(frame[0] ?? 0);
          else if (frame.type === "heard") heard.resolve(frame.text);
        },
        end: (code) => closed.resolve(code),
      });
      port.write({ type: "listen", language: "auto", rate: 16000, turn: 1 });
      port.write(Buffer.from(botId === a ? "11" : "22"));
      port.write({ type: "done", turn: 1 });
      port.write({ type: "say", id: 2, text: "Read this" });
      return { port, result: Promise.all([heard.promise, audio.promise]), closed: closed.promise };
    };
    const [main, other] = await Promise.all([act(a), act(b)]);
    assert.deepEqual(await main.result, ["1", 1]);
    assert.deepEqual(await other.result, ["2", 2]);
    await disconnect();
    assert.equal(await other.closed, LIVE_CLOSE.dropped);
    other.port.write(Buffer.from("33"));
    assert.deepEqual(left.heard, [11]);
    assert.deepEqual(right.heard, [22]);
    main.port.close(true);
  },
);
