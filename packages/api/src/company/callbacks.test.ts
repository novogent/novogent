import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { PluginRelay, type Invocation, type PluginAnswer } from "./callbacks";

test("a disconnect retires matching local call IDs before a reply can reach either namesake", async () => {
  const request: Invocation = {
    target: { name: "ada", proof: "1:2:3" },
    session: "s1",
    route: { kind: "approval" },
    args: { request: "r1", patterns: ["example"] },
  };
  const open = async () => {
    const controller = new AbortController();
    const operation = randomUUID();
    const listener =
      Promise.withResolvers<(call: Invocation, signal: AbortSignal) => Promise<PluginAnswer>>();
    const relay = new PluginRelay(async (send) => {
      listener.resolve(send);
      return async () => {};
    }, 1);
    const stream = relay.subscribe(operation, controller.signal);
    await stream.next();
    const send = await listener.promise;
    const pending = send(request, controller.signal);
    assert.deepEqual((await stream.next()).value, { kind: "call", order: 1, invocation: request });
    return { controller, operation, relay, stream, pending };
  };
  const lost = await open();
  const live = await open();
  const receipt = {
    order: 1,
    target: request.target,
    answer: { ok: true as const, body: { kept: true } },
  };
  try {
    lost.controller.abort();
    assert.equal(lost.relay.answer(lost.operation, receipt), false);
    assert.equal(live.relay.answer(lost.operation, receipt), false);
    assert.equal(live.relay.answer(live.operation, receipt), true);
    assert.deepEqual(await live.pending, receipt.answer);
    const failed = await lost.pending;
    assert.ok(!failed.ok && failed.status === 503);
  } finally {
    lost.controller.abort();
    live.controller.abort();
    await Promise.all([lost.stream.return(undefined), live.stream.return(undefined)]);
  }
});

test("only the original stream and profile can settle a callback once", async () => {
  const operation = randomUUID();
  const controller = new AbortController();
  const target = { name: "ada", proof: "1:2:3" };
  const request: Invocation = {
    target,
    route: { kind: "tool", name: "request_secret" },
    args: {},
    session: "s1",
  };
  const sent =
    Promise.withResolvers<(call: Invocation, signal: AbortSignal) => Promise<PluginAnswer>>();
  let closed = false;
  const relay = new PluginRelay(async (send) => {
    sent.resolve(send);
    return async () => {
      closed = true;
    };
  }, 1);
  const channel = relay.subscribe(operation, controller.signal);
  assert.deepEqual((await channel.next()).value, { kind: "ready" });
  const send = await sent.promise;
  const first = send(request, controller.signal);
  assert.deepEqual((await channel.next()).value, { kind: "call", order: 1, invocation: request });
  const receipt = { order: 1, target, answer: { ok: true as const, body: { asked: true } } };
  assert.equal(relay.answer(randomUUID(), receipt), false);
  assert.equal(
    relay.answer(operation, { ...receipt, target: { ...target, proof: "2:3:4" } }),
    false,
  );
  assert.equal(relay.answer(operation, { ...receipt, target: { ...target, name: "bora" } }), false);
  assert.equal((await send(request, controller.signal)).ok, false);
  assert.equal(relay.answer(operation, receipt), true);
  assert.deepEqual(await first, receipt.answer);
  assert.equal(relay.answer(operation, receipt), false);
  const second = send({ ...request, route: { kind: "approval" } }, controller.signal);
  await channel.next();
  controller.abort();
  assert.equal((await second).ok, false);
  assert.equal((await channel.next()).done, true);
  await relay.closed();
  assert.ok(closed);
  assert.equal(relay.answer(operation, { ...receipt, order: 2 }), false);
  await assert.rejects(relay.subscribe(randomUUID(), new AbortController().signal).next(), /bound/);
});
