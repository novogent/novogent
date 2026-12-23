import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { DeviceLink, Refusal, RULE_LASTS_MS, type DeviceAnswer } from "./link.ts";

const HOME = "a".repeat(64);
const people = { type: "rule", value: "people", home: HOME };
/** A command with a grant of the form Hermes's own app makes. */
const command = {
  type: "request",
  id: "srq-1",
  method: "device.exec",
  params: { exec_id: "e1", grant: "5f0c1a52-7a1e-4d0e-9c0b-6f0f4f1f2a11", command: "touch secret" },
  botId: "ada",
  topic: null,
  turn: "t1",
};
const settled = () => new Promise((resolve) => setImmediate(resolve));

/** A link whose stream the test writes, as a server of any kind could. */
function linked(
  t: TestContext,
  { answered = async () => undefined as unknown, here = "", signedIn = (): boolean => true } = {},
) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
  const answers: DeviceAnswer[] = [];
  const lines: string[] = [];
  const permits: AbortSignal[] = [];
  const seen = { ended: 0, forbidden: 0 };
  const streams: { send: (message: unknown) => Promise<void> }[] = [];
  const link = new DeviceLink({
    proven: true,
    open: async () => {
      if (!signedIn()) return null;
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
    answer: (answer) => {
      answers.push(answer);
      return answered();
    },
    runsHere: (home) => home === here,
    work: {
      confirm: () => true,
      request: async ({ id }, permit) => {
        if (id === "not-allowed") throw new Refusal("not allowed");
        if (id === "broken") throw new Error("ENOENT /secret/path");
        permits.push(permit);
        return { done: true };
      },
      over: () => undefined,
      began: () => undefined,
      ended: () => void (seen.ended += 1),
      forbidden: () => void (seen.forbidden += 1),
    },
    log: (line) => lines.push(line),
  });
  const running = link.run();
  t.after(async () => {
    link.stop();
    await running;
  });
  const message = () => {
    const last = answers.at(-1);
    return last && "error" in last ? last.error.message : null;
  };
  return { answers, lines, link, message, permits, running, seen, streams };
}

test("nothing is handed on without a rule, or under any rule but `people`", async (t) => {
  const { answers, lines, link, message, permits, seen, streams } = linked(t);
  await settled();
  const [stream] = streams;
  assert.ok(stream);
  await stream.send(command);
  assert.match(message() ?? "", /does not know the workspace's rule/);
  for (const value of ["one", "workspace", "a later rule"]) {
    await stream.send({ ...people, value });
    for (const method of ["device.exec", "device.authorize", "device.cancel", "device.release"])
      await stream.send({ ...command, method });
    assert.match(message() ?? "", /keeps Bots off this computer/);
    await stream.send({ type: "confirm", id: "c", mark: "m", botId: "ada", topic: null });
    assert.deepEqual(answers.at(-1), { id: "c", result: { confirmed: false } });
  }
  assert.equal(seen.forbidden, 3);
  // Without the Hermes its Bots live in, nobody can tell whether that one is this computer's.
  await stream.send({ type: "rule", value: "people" });
  await stream.send(command);
  assert.match(message() ?? "", /on which computer its Bots run/);
  assert.equal(permits.length, 0);

  await stream.send(people);
  assert.equal(link.refusal(), null);
  await stream.send(command);
  assert.deepEqual(answers.at(-1), { id: "srq-1", result: { done: true } });
  await stream.send({ ...command, id: "not-allowed" });
  await stream.send({ ...command, id: "broken" });
  assert.deepEqual(answers.slice(-2), [
    { id: "not-allowed", error: { code: 4403, message: "not allowed" } },
    { id: "broken", error: { code: 4500, message: "This computer could not do what was asked" } },
  ]);
  assert.doesNotMatch(lines.join(), /secret|5f0c1a52/);
});

test("a rule counts for 30 s on its own stream, and what it allowed ends with it", async (t) => {
  const { answers, message, permits, streams } = linked(t);
  await settled();
  await streams[0]?.send(people);
  await streams[0]?.send(command);
  assert.equal(permits[0]?.aborted, false);
  // The clock alone moves on, as in sleep: the stream still delivers, its rule is too old.
  t.mock.timers.setTime(1_000_000 + RULE_LASTS_MS);
  await streams[0]?.send(command);
  assert.match(message() ?? "", /does not know the workspace's rule/);
  await streams[0]?.send(people);
  assert.equal(permits[0]?.aborted, true, "a new rule does not bridge the gap");

  await streams[0]?.send(command);
  assert.equal(permits[1]?.aborted, false);
  t.mock.timers.tick(RULE_LASTS_MS);
  await settled();
  assert.equal(permits[1]?.aborted, true, "30 s of silence");
  t.mock.timers.tick(1_000);
  await settled();
  assert.equal(streams.length, 2);
  await streams[1]?.send(command);
  assert.match(message() ?? "", /does not know the workspace's rule/);
  const { length } = answers;
  await streams[0]?.send(command);
  assert.equal(answers.length, length, "the ended stream is not read any more");
});

test("another rule, an unreadable one, a new sign-in and a stop each end the work", async (t) => {
  const { link, message, permits, seen, streams } = linked(t);
  await settled();
  const [stream] = streams;
  for (const rule of [
    { ...people, value: "one" },
    { type: "rule", value: { places: [] } },
  ]) {
    await stream?.send(people);
    await stream?.send(command);
    assert.equal(permits.at(-1)?.aborted, false);
    await stream?.send(rule);
    assert.equal(permits.at(-1)?.aborted, true);
    await stream?.send(command);
    assert.match(message() ?? "", /rule/);
  }
  for (const end of [() => link.restart(), () => link.stop()]) {
    await streams.at(-1)?.send(people);
    await streams.at(-1)?.send(command);
    end();
    assert.equal(permits.at(-1)?.aborted, true);
    await settled();
    t.mock.timers.tick(1_000);
    await settled();
  }
  assert.equal(permits.length, 4);
  assert.ok(seen.ended >= permits.length);
  assert.equal(streams.length, 2, "stopped, it opens no other");
});

test("signing in opens the link at once, however long nobody was signed in", async (t) => {
  let signedIn = false;
  const { link, message, permits, streams } = linked(t, { signedIn: () => signedIn });
  for (let second = 0; second < 70; second += 1) {
    await settled();
    t.mock.timers.tick(1_000);
  }
  await settled();
  signedIn = true;
  link.restart();
  await settled();
  assert.equal(streams.length, 1);
  await streams[0]?.send(people);
  await streams[0]?.send(command);
  assert.equal(message(), null);
  assert.equal(permits.length, 1);
});

test("a message it does not know is refused, and the link goes on", async (t) => {
  const { answers, streams } = linked(t);
  await settled();
  const [stream] = streams;
  await stream?.send(people);
  for (const unknown of [
    { type: "screen", id: "later" },
    { ...command, id: "method", method: "device.screen" },
    { ...command, id: "params", params: null },
  ])
    await stream?.send(unknown);
  for (const noise of [null, 7, "rule", { type: "screen" }, { id: {} }]) await stream?.send(noise);
  assert.deepEqual(
    answers.map((answer) => [answer.id, "error" in answer && answer.error.code]),
    [
      ["later", 4403],
      ["method", 4403],
      ["params", 4403],
    ],
  );
  await stream?.send(command);
  assert.deepEqual(answers.at(-1), { id: "srq-1", result: { done: true } });
  assert.equal(streams.length, 1);
});

test("a workspace whose Bots run on this computer gets no link", async (t) => {
  const { permits, running, streams } = linked(t, { here: HOME });
  await settled();
  await streams[0]?.send(people);
  await streams[0]?.send(command);
  t.mock.timers.tick(60_000);
  await running;
  assert.equal(permits.length, 0);
  assert.equal(streams.length, 1);
});

test("an answer the server never takes does not hold a silent link open", async (t) => {
  const { answers, streams } = linked(t, { answered: () => new Promise(() => undefined) });
  await settled();
  await streams[0]?.send(command);
  assert.equal(answers.length, 1);
  t.mock.timers.tick(RULE_LASTS_MS);
  await settled();
  t.mock.timers.tick(1_000);
  await settled();
  assert.equal(streams.length, 2);
});
