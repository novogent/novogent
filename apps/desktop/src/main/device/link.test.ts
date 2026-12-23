import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { DeviceLink, RULE_LASTS_MS, type DeviceRefusal } from "./link.ts";

/** A command with a grant of the form Hermes's own app makes. */
const forged = {
  type: "request",
  id: "srq-1",
  method: "device.exec",
  params: {
    device_id: "computer-1",
    exec_id: "e1",
    grant: "5f0c1a52-7a1e-4d0e-9c0b-6f0f4f1f2a11",
    command: "touch /tmp/forged",
  },
};
const settled = () => new Promise((resolve) => setImmediate(resolve));

/** A link whose stream the test writes, as a server of any kind could. */
function linked(t: TestContext, answered: () => Promise<void> = async () => undefined) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const answers: DeviceRefusal[] = [];
  const lines: string[] = [];
  const streams: { send: (message: unknown) => Promise<void> }[] = [];
  const link = new DeviceLink({
    open: async () => {
      const waiting: unknown[] = [];
      let wake = () => undefined as void;
      streams.push({
        send: async (message) => {
          waiting.push(message);
          wake();
          await settled();
        },
      });
      return (async function* () {
        for (;;) {
          while (waiting.length > 0) yield waiting.shift();
          await new Promise<void>((resolve) => (wake = resolve));
        }
      })();
    },
    answer: (refusal) => {
      answers.push(refusal);
      return answered();
    },
    log: (line) => lines.push(line),
  });
  const running = link.run();
  t.after(async () => {
    link.stop();
    await running;
  });
  return { answers, lines, streams };
}

test("a forged command is refused whatever the rule, and without one", async (t) => {
  const { answers, lines, streams } = linked(t);
  await settled();
  const [stream] = streams;
  assert.ok(stream);
  await stream.send(forged);
  for (const value of ["one", "workspace", "a later rule", "people"]) {
    await stream.send({ type: "rule", value });
    for (const method of ["device.exec", "device.authorize", "device.cancel", "device.release"])
      await stream.send({ ...forged, method });
  }
  assert.equal(answers.length, 17);
  assert.ok(answers.every(({ id, error }) => id === "srq-1" && error.code === 4403));
  const said = answers.map(({ error }) => error.message);
  assert.match(said[0] ?? "", /does not know the workspace's rule/);
  assert.ok(said.slice(1, 13).every((message) => /keeps Bots off this computer/.test(message)));
  assert.ok(said.slice(13).every((message) => /has not allowed this Bot/.test(message)));
  assert.ok(!lines.join().includes("forged") && !lines.join().includes(forged.params.grant));
});

test("a rule counts for 30 s on its own stream, and a silent link is opened again", async (t) => {
  const { answers, streams } = linked(t);
  await settled();
  await streams[0]?.send({ type: "rule", value: "people" });
  // The clock alone moves on, as after a sleep: the stream still delivers, its rule is too old.
  t.mock.timers.setTime(1_000_000 + RULE_LASTS_MS);
  await streams[0]?.send(forged);
  assert.match(answers.at(-1)?.error.message ?? "", /does not know the workspace's rule/);

  t.mock.timers.tick(RULE_LASTS_MS);
  await settled();
  t.mock.timers.tick(1_000);
  await settled();
  assert.equal(streams.length, 2);
  await streams[1]?.send(forged);
  assert.match(answers.at(-1)?.error.message ?? "", /does not know the workspace's rule/);
  const { length } = answers;
  await streams[0]?.send(forged);
  assert.equal(answers.length, length, "the ended stream is not read any more");
});

test("an answer the server never takes does not hold a silent link open", async (t) => {
  const { answers, streams } = linked(t, () => new Promise(() => undefined));
  await settled();
  await streams[0]?.send(forged);
  assert.equal(answers.length, 1);
  t.mock.timers.tick(RULE_LASTS_MS);
  await settled();
  t.mock.timers.tick(1_000);
  await settled();
  assert.equal(streams.length, 2);
});
