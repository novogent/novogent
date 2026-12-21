import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

import { PluginRelay, type Invocation, type PluginAnswer } from "./callbacks";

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
