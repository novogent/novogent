import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { HermesHub } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import type { Wakefulness } from "@novogent/installer/keep-awake";

import { BindingError } from "./bindings";
import { executeWake, startPeerWake, wakeAction, wakeResult } from "./wake-actions";

async function machine(t: TestContext, busy: () => Promise<boolean>) {
  const home = await mkdtemp(join(tmpdir(), "novogent-wake-"));
  const hub = new HermesHub({ install: { home, agentDir: home, bin: join(home, "unused") } });
  let reads = 0;
  hub.api.request = async (_method, path, request) => {
    assert.equal(path, "/api/status");
    reads++;
    return request.schema.parse({
      version: HERMES_MIN_VERSION,
      gateway_running: true,
      gateway_busy: await busy(),
    });
  };
  const changes: boolean[] = [];
  const hold: Wakefulness = {
    set: (awake) => changes.push(awake),
    holding: () => changes.at(-1) ?? false,
  };
  const connections: AbortController[] = [];
  const connect = () => {
    const connection = new AbortController();
    connections.push(connection);
    return connection;
  };
  t.after(async () => {
    for (const connection of connections) connection.abort();
    await hub.close();
    await rm(home, { recursive: true, force: true });
  });
  return { home, hub, connect, changes, options: { hold, applies: true }, reads: () => reads };
}

test("paired machines hold independently and persist only the local preference across disconnects", async (t) => {
  const first = await machine(t, async () => true);
  const second = await machine(t, async () => false);
  const one = first.connect();
  const two = second.connect();
  await Promise.all([
    startPeerWake(first.hub, one.signal, first.options),
    startPeerWake(first.hub, one.signal, first.options),
    startPeerWake(second.hub, two.signal, second.options),
  ]);
  assert.equal(first.reads(), 1);
  assert.equal(second.reads(), 1);
  assert.deepEqual(first.changes, [true]);
  assert.deepEqual(second.changes, [false]);
  const result = await executeWake(second.hub, "default", { op: "set", mode: "always" });
  assert.deepEqual(wakeResult.parse(result), {
    op: "set",
    value: { mode: "always", applies: true, holding: true },
  });
  assert.equal(first.options.hold.holding(), true);
  assert.equal(second.options.hold.holding(), true);
  await executeWake(first.hub, "default", { op: "set", mode: "off" });
  assert.equal(first.options.hold.holding(), false);
  assert.equal(second.options.hold.holding(), true);
  two.abort();
  assert.equal(second.options.hold.holding(), false);
  await assert.rejects(executeWake(second.hub, "default", { op: "get" }), BindingError);
  for (const [home, mode] of [
    [first.home, "off"],
    [second.home, "always"],
  ] as const) {
    const folder = join(home, "novogent");
    assert.deepEqual(await readdir(folder), ["keep-awake.json"]);
    assert.deepEqual(JSON.parse(await readFile(join(folder, "keep-awake.json"), "utf8")), { mode });
  }
  await startPeerWake(second.hub, second.connect().signal, second.options);
  assert.deepEqual(await executeWake(second.hub, "default", { op: "get" }), {
    op: "get",
    value: result.value,
  });
  assert.equal(second.reads(), 1);
  one.abort();
  assert.equal(second.options.hold.holding(), true);
});

test("an old gateway response cannot resume an aborted hold or override the new connection", async (t) => {
  const checking = Promise.withResolvers<void>();
  const old = Promise.withResolvers<boolean>();
  let previous = true;
  const { hub, changes, connect, options } = await machine(t, async () => {
    if (!previous) return false;
    checking.resolve();
    return old.promise;
  });
  const session = connect();
  await assert.rejects(executeWake(hub, "default", { op: "set", mode: "always" }), BindingError);
  const starting = startPeerWake(hub, session.signal, options);
  await checking.promise;
  await assert.rejects(startPeerWake(hub, connect().signal, options), BindingError);
  session.abort();
  previous = false;
  await startPeerWake(hub, connect().signal, options);
  old.resolve(true);
  await starting;
  assert.deepEqual(changes, [false, false]);
  await assert.rejects(executeWake(hub, "ada", { op: "set", mode: "always" }), {
    code: "FORBIDDEN",
  });
  assert.equal(options.hold.holding(), false);
  assert.equal(wakeAction.safeParse({ op: "set", mode: "always", home: "other" }).success, false);
  assert.equal(wakeAction.safeParse({ op: "get", profile: "ada" }).success, false);
});

test("a broken preference can be replaced without disconnecting the machine", async (t) => {
  const { home, hub, connect, options } = await machine(t, async () => true);
  const folder = join(home, "novogent");
  await mkdir(folder);
  await writeFile(join(folder, "keep-awake.json"), "{}");
  await startPeerWake(hub, connect().signal, options);
  assert.equal(options.hold.holding(), false);
  await assert.rejects(executeWake(hub, "default", { op: "get" }), BindingError);
  const { value } = await executeWake(hub, "default", { op: "set", mode: "working" });
  assert.equal(value.holding, true);
});

test("one machine cannot follow a settings folder linked to another home", async (t) => {
  const first = await machine(t, async () => true);
  const second = await machine(t, async () => true);
  await startPeerWake(first.hub, first.connect().signal, first.options);
  await executeWake(first.hub, "default", { op: "set", mode: "always" });
  await symlink(join(first.home, "novogent"), join(second.home, "novogent"), "junction");
  await startPeerWake(second.hub, second.connect().signal, second.options);
  assert.equal(second.options.hold.holding(), false);
  await assert.rejects(
    executeWake(second.hub, "default", { op: "set", mode: "off" }),
    BindingError,
  );
  const { value } = await executeWake(first.hub, "default", { op: "get" });
  assert.equal(value.mode, "always");
});
