import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";

import { DeviceConnection, DeviceRefused, type DeviceRequest } from "./device-connection";
import type { RawServerRequest } from "./gateway-module";
import { REQUEST_CHANNEL_PATH } from "./install";

const COMPUTER = { id: "computer-0001", os: "macos", arch: "arm64" } as const;

interface FakeChannel {
  sent: [string, Record<string, unknown>][];
  declares: Record<string, unknown>;
  hears(request: RawServerRequest): void;
}

/** Hermes's channel as far as the connection uses it, loaded from a folder as the installed one is. */
async function opened(t: TestContext, answer: (request: DeviceRequest) => Promise<object>) {
  const agentDir = mkdtempSync(join(tmpdir(), "novogent-device-"));
  t.after(() => rmSync(agentDir, { recursive: true, force: true }));
  const path = join(agentDir, REQUEST_CHANNEL_PATH);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    `export class JsonRpcRequestChannel {
      sent = [];
      constructor(options) { this.declares = options.userDevice(); globalThis.novogentTestChannel = this; }
      attach() {} detach() {} handleFrame() {} redeclareDevice() {}
      onRequest(hears) { this.hears = hears; }
      async waitForCapabilities() {}
      async request(method, params) { this.sent.push([method, params]); return { device_bridge: true }; }
    }`,
  );
  const sockets: (EventTarget & { shut: boolean })[] = [];
  const real = globalThis.WebSocket;
  t.after(() => void Object.assign(globalThis, { WebSocket: real }));
  Object.assign(globalThis, {
    WebSocket: class extends EventTarget {
      shut = false;
      constructor() {
        super();
        sockets.push(this);
        queueMicrotask(() => this.dispatchEvent(new Event("open")));
      }
      close() {
        this.shut = true;
      }
    },
  });
  const connection = await DeviceConnection.open({
    agentDir,
    profile: "ada",
    session: "s1",
    computer: COMPUTER,
    connect: async () => ({ url: "ws://unused", protocols: [], profile_id: "", instance_id: "" }),
    answer: async (request) => ({ ...(await answer(request)) }),
    log: () => undefined,
    signal: new AbortController().signal,
  });
  const channel = Reflect.get(globalThis, "novogentTestChannel") as FakeChannel;
  const [socket] = sockets;
  assert.ok(socket);
  const ask = (method: string, params: object) =>
    new Promise<unknown>((resolve) => {
      channel.hears({
        id: "r1",
        method,
        params: { session_id: "s1", profile: "ada", device_id: COMPUTER.id, ...params },
        respond: resolve,
        fail: resolve,
      });
    });
  return { connection, channel, socket, ask };
}

test("the computer is declared without naming it, before the chat is attached, and taken away on close", async (t) => {
  const { connection, channel, socket } = await opened(t, async () => ({}));
  const [declared, attached] = channel.sent;
  assert.equal(declared?.[0], "client.capabilities");
  const device = declared[1].device as Record<string, unknown>;
  assert.equal(channel.declares, device, "Hermes's channel turns requests away without it");
  assert.deepEqual([device.hostname, device.username, device.home], ["", "", "~"]);
  assert.deepEqual(attached, ["session.resume", { session_id: "s1", omit_messages: true }]);
  await connection.close();
  assert.deepEqual(channel.sent.at(-1), [
    "client.capabilities",
    { device: { device_id: COMPUTER.id, mode: "off" } },
  ]);
  assert.ok(socket.shut && connection.closed.aborted);
});

test("only a request for this chat, Bot and computer reaches whoever answers", async (t) => {
  const heard: string[] = [];
  const { socket, connection, ask } = await opened(t, async ({ method }) => {
    heard.push(method);
    if (method === "device.exec") throw new DeviceRefused("Not in this turn");
    if (method === "device.cancel") throw new Error("a detail nobody else may read");
    return { denied: true };
  });
  const exec = { exec_id: "e1", grant: "g1", command: "ls" };
  assert.equal(await ask("device.exec", { ...exec, session_id: "s2" }), 4403);
  assert.equal(await ask("device.exec", { ...exec, profile: "bora" }), 4403);
  assert.equal(await ask("device.exec", { ...exec, device_id: "computer-0002" }), 4404);
  assert.equal(await ask("device.fs.read", {}), 4500);
  assert.equal(await ask("approval", {}), -32601);
  assert.deepEqual(heard, []);
  assert.deepEqual(await ask("device.authorize", { tool: "terminal", summary: "ls" }), {
    denied: true,
  });
  assert.equal(await ask("device.exec", exec), 4403);
  assert.equal(await ask("device.cancel", { exec_id: "e1" }), 4500);
  socket.dispatchEvent(new Event("close"));
  assert.ok(connection.closed.aborted, "a lost socket ends it, and nothing opens it again");
});
