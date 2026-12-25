import assert from "node:assert/strict";
import { test } from "node:test";

import type { BotEvent, botModels } from "@novogent/hermes";

import type { BusyInput } from "../schemas/bots";
import type { ChatEvent } from "../schemas/chat";
import { BotLive, type BotLiveSource } from "./bot-live";

// The live view fed by a stand-in for the Bot's connection. Hermes's `session.info` names the
// model of the agent it built for the last turn; the profile names the model the next turn runs.

type ChatInfo = Awaited<ReturnType<BotLiveSource["chatInfo"]>>;
type InfoEvent = Extract<ChatEvent, { type: "info" }>;

function setup(
  chat: ChatInfo,
  configured: string | null,
  busyInput?: () => Promise<BusyInput>,
  chatCost?: () => Promise<botModels.SessionCost | null>,
) {
  let hermes: ((event: BotEvent) => void) | null = null;
  const source: BotLiveSource = {
    subscribe: (listener) => {
      hermes = listener;
      return () => {
        hermes = null;
      };
    },
    belongsTo: () => true,
    open: () => Promise.reject(new Error("not opened in these tests")),
    openAsks: () => [],
    chatInfo: async () => chat,
    queueState: async () => ({ running: false, queued: [], started: [], lost: [] }),
    readControl: async () => ({ goal: null, loop: null }),
    resolveLost: async () => undefined,
    runningHelpers: async () => [],
  };
  const live = new BotLive(source, null, async () => configured, busyInput, chatCost);
  const told: ChatEvent[] = [];
  live.subscribe((event) => told.push(event));
  return {
    live,
    told,
    send: (event: BotEvent) => hermes?.(event),
    shown: () => live.snapshot().find((event): event is InfoEvent => event.type === "info"),
  };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test("between turns the chat shows the profile's model, not the last turn's", async () => {
  const { live, shown } = setup({ model: "old-model", reasoning_effort: "high" }, "new-model");
  await live.refreshInfo();
  assert.equal(shown()?.model, "new-model");
  assert.equal(shown()?.thinking, "deep");
});

test("an idle session.info with the last turn's model is replaced by the profile's", async () => {
  const { told, send, shown } = setup({ model: "old-model" }, "new-model");
  send({ type: "session.info", sessionId: "s1", model: "old-model", askFirst: true });
  await settle();
  assert.equal(shown()?.model, "new-model");
  assert.equal(shown()?.askFirst, true);
  assert.ok(
    told.every((event) => event.type !== "info" || event.model !== "old-model"),
    "the last turn's model never reaches a client",
  );
});

test("during a turn the chat shows the model Hermes runs it with", async () => {
  const { send, shown } = setup({ model: "running-model" }, "profile-model");
  send({ type: "turn.start", sessionId: "s1" });
  send({ type: "session.info", sessionId: "s1", model: "running-model" });
  await settle();
  assert.equal(shown()?.model, "running-model");
});

test("the chat says what a message sent during a reply does, as the Bot's setting reads now", async () => {
  let saved: BusyInput = "redirect";
  const { live, shown } = setup({}, null, async () => saved);
  await live.refreshInfo();
  assert.equal(shown()?.busyInput, "redirect");
  saved = "queue";
  await live.refreshInfo();
  assert.equal(shown()?.busyInput, "queue");
});

test("the chat's cost so far comes from Hermes's session store, and a failed read shows none", async () => {
  let cost: () => Promise<botModels.SessionCost | null> = async () => ({
    usd: 0.12,
    included: false,
  });
  const { live, shown } = setup({ model: "m" }, null, undefined, () => cost());
  await live.refreshInfo();
  assert.equal(shown()?.costUsd, 0.12);
  assert.equal(shown()?.costIncluded, undefined);
  cost = async () => {
    throw new Error("the API host is away");
  };
  const fresh = setup({ model: "m" }, null, undefined, () => cost());
  await fresh.live.refreshInfo();
  assert.equal(fresh.shown()?.costUsd, undefined);
});

test("the chat knows what its model costs to read, and drops the price of another model", async () => {
  let model = "priced";
  const source: BotLiveSource = {
    subscribe: () => () => undefined,
    belongsTo: () => true,
    open: () => Promise.reject(new Error("not opened in this test")),
    openAsks: () => [],
    chatInfo: async () => null,
    queueState: async () => ({ running: false, queued: [], started: [], lost: [] }),
    readControl: async () => ({ goal: null, loop: null }),
    resolveLost: async () => undefined,
    runningHelpers: async () => [],
  };
  const live = new BotLive(
    source,
    null,
    async () => model,
    undefined,
    undefined,
    undefined,
    async (asked) => (asked === "priced" ? { input: 5, cached: 0.5 } : null),
  );
  const price = () =>
    live.snapshot().find((event): event is InfoEvent => event.type === "info")?.readPrice;
  await live.refreshInfo();
  await settle();
  assert.deepEqual(price(), { input: 5, cached: 0.5 });
  model = "unpriced";
  await live.refreshInfo();
  await settle();
  assert.equal(price(), null);
});

test("without a profile model the chat keeps the one Hermes names", async () => {
  const { live, shown } = setup({ model: "hermes-model" }, null);
  await live.refreshInfo();
  assert.equal(shown()?.model, "hermes-model");
});

// Hermes's queue, as `session.info` lists it while a turn runs.
const queue = (items: { id: string; text: string }[], started: string[] = []): BotEvent => ({
  type: "session.info",
  sessionId: "s1",
  pending: { queued: items, started, lost: [] },
});
const queueOf = (live: BotLive) =>
  live.snapshot().find((event) => event.type === "queue") as
    | Extract<ChatEvent, { type: "queue" }>
    | undefined;

test("a queued message taken back ends without ending the turn that runs", async () => {
  const { live, told, send } = setup({}, null);
  send({ type: "turn.start", sessionId: "s1" });
  send(queue([{ id: "a2", text: "after this" }], ["a1"]));
  assert.deepEqual(queueOf(live)?.items, [{ id: "a2", text: "after this" }]);

  // Hermes ends the taken-back admission with a completion of its own.
  send({
    type: "turn.complete",
    sessionId: "s1",
    text: "",
    status: "complete",
    admissionId: "a2",
    outcome: "cancelled",
  });
  assert.equal(live.running, true, "the running turn goes on");
  assert.deepEqual(queueOf(live)?.items, []);
  assert.ok(told.every((event) => event.type !== "turn.end"));

  send({
    type: "turn.complete",
    sessionId: "s1",
    text: "done",
    status: "complete",
    admissionId: "a1",
  });
  assert.equal(live.running, false);
});

test("a queued message that begins its turn is named as started", async () => {
  const { live, told, send } = setup({}, null);
  send({ type: "turn.start", sessionId: "s1" });
  live.addQueued({ id: "a2", text: "next" });
  send(queue([{ id: "a2", text: "next" }], ["a1"]));
  send({
    type: "turn.complete",
    sessionId: "s1",
    text: "one",
    status: "complete",
    admissionId: "a1",
  });
  send({ type: "turn.start", sessionId: "s1" });
  send(queue([], ["a2"]));
  const last = told.filter((event) => event.type === "queue").at(-1);
  assert.deepEqual(last, { type: "queue", items: [], started: ["a2"] });

  // Its own end is a real turn end.
  send({
    type: "turn.complete",
    sessionId: "s1",
    text: "two",
    status: "complete",
    admissionId: "a2",
  });
  assert.equal(live.running, false);
});

test("a message admitted to an idle chat is not shown as queued", async () => {
  const { live, told, send } = setup({}, null);
  assert.equal(live.addQueued({ id: "a1", text: "hello" }), false);
  // Hermes lists it as queued for the moment before its turn starts.
  send(queue([{ id: "a1", text: "hello" }]));
  assert.deepEqual(queueOf(live)?.items, []);
  assert.ok(
    told.every((event) => event.type !== "queue"),
    "no client hears of a queue",
  );
  send({ type: "turn.start", sessionId: "s1" });
  send(queue([], ["a1"]));
  assert.equal(live.addQueued({ id: "a1", text: "hello" }), false, "it already began its turn");
  assert.deepEqual(queueOf(live)?.items, []);
});

test("a client that connects sees the queue, even when it is empty", async () => {
  const { live, send } = setup({}, null);
  assert.deepEqual(queueOf(live)?.items, []);
  send({ type: "turn.start", sessionId: "s1" });
  send(queue([{ id: "a2", text: "later" }], ["a1"]));
  assert.deepEqual(queueOf(live)?.items, [{ id: "a2", text: "later" }]);
});

test("every stream opens with whether a turn runs, before the state as it stands", async () => {
  const { live, send } = setup({}, null);
  assert.deepEqual(live.snapshot()[0], { type: "sync", running: false });
  send({ type: "turn.start", sessionId: "s1" });
  assert.deepEqual(live.snapshot()[0], { type: "sync", running: true });
  assert.ok(
    live.snapshot().findIndex((event) => event.type === "turn.start") > 0,
    "the running turn follows the sync",
  );
  send({ type: "turn.complete", sessionId: "s1", text: "done", status: "complete" });
  assert.deepEqual(live.snapshot()[0], { type: "sync", running: false });
});

test("a turn lost in a gateway restart is resolved once, and open chats read the history again", async () => {
  let hermes: ((event: BotEvent) => void) | null = null;
  const asked: string[] = [];
  let refuse = true;
  const source: BotLiveSource = {
    subscribe: (listener) => {
      hermes = listener;
      return () => {
        hermes = null;
      };
    },
    belongsTo: () => true,
    open: () => Promise.reject(new Error("not opened in this test")),
    openAsks: () => [],
    chatInfo: async () => ({}),
    runningHelpers: async () => [],
    queueState: async () => ({ running: false, queued: [], started: [], lost: [] }),
    readControl: async () => ({ goal: null, loop: null }),
    resolveLost: async (lost) => {
      asked.push(`${lost.id}@${lost.generation}`);
      if (refuse) throw new Error("the gateway is still starting");
    },
  };
  const live = new BotLive(source, null, async () => null);
  const told: ChatEvent[] = [];
  live.subscribe((event) => told.push(event));
  const pending = {
    queued: [{ id: "a2", text: "the next message" }],
    started: [],
    lost: [{ id: "a1", generation: 7 }],
  };
  const info = (): BotEvent => ({ type: "session.info", sessionId: "s1", pending });

  hermes!(info());
  hermes!(info());
  await settle();
  assert.deepEqual(asked, ["a1@7"], "asked once while the first call is out");
  assert.ok(!told.some((event) => event.type === "refresh"), "nothing changed while it failed");

  refuse = false;
  hermes!(info());
  await settle();
  assert.deepEqual(asked, ["a1@7", "a1@7"], "a failed resolve is asked again");
  assert.ok(
    told.some((event) => event.type === "refresh"),
    "open chats read the history again",
  );

  hermes!(info());
  await settle();
  assert.equal(asked.length, 2, "a resolved turn is not asked again");
});

test("after a reconnect, a turn Hermes no longer runs ends; one it still runs goes on", async () => {
  let hermes: ((event: BotEvent) => void) | null = null;
  let running = false;
  let answer: () => void = () => undefined;
  const source: BotLiveSource = {
    subscribe: (listener) => {
      hermes = listener;
      return () => {
        hermes = null;
      };
    },
    belongsTo: () => true,
    open: () => Promise.reject(new Error("not opened in this test")),
    openAsks: () => [],
    chatInfo: async () => ({}),
    // Answers when the test says so, as it stood when asked.
    queueState: () => {
      const now = running;
      return new Promise((resolve) => {
        answer = () => resolve({ running: now, queued: [], started: [], lost: [] });
      });
    },
    readControl: async () => ({ goal: null, loop: null }),
    resolveLost: async () => undefined,
    runningHelpers: async () => [],
  };
  const live = new BotLive(source, null, async () => null);
  const told: ChatEvent[] = [];
  live.subscribe((event) => told.push(event));

  running = true;
  hermes!({ type: "turn.start", sessionId: "s1" });
  hermes!({ type: "resync" });
  answer();
  await settle();
  assert.equal(live.running, true, "a turn the new gateway still runs stays live");

  // The gateway restarted and dropped the turn without recording it.
  running = false;
  hermes!({ type: "resync" });
  answer();
  await settle();
  assert.equal(live.running, false);
  assert.deepEqual(told.at(-1), { type: "turn.end", status: "complete", text: "" });

  // A turn that starts while the answer is on its way is not the one the answer is about.
  hermes!({ type: "resync" });
  running = true;
  hermes!({ type: "turn.start", sessionId: "s1" });
  answer();
  await settle();
  assert.equal(live.running, true, "the newer turn goes on");
});

test("the loop Hermes reports reaches a new subscriber, and a stop takes it off", async () => {
  const { live, send } = setup({}, null);
  const loop = {
    prompt: "Watch the build",
    status: "active",
    intervalSeconds: 3600,
    runs: 1,
    times: 3,
    until: "",
    nextRunAt: 1_800_003_600,
    heldByGoal: false,
  };
  send({ type: "control", sessionId: "s1", goal: null, loop });
  await settle();
  const control = () => live.snapshot().find((event) => event.type === "control");
  assert.deepEqual(control(), { type: "control", goal: null, loop });

  send({ type: "control", sessionId: "s1", goal: null, loop: null });
  await settle();
  assert.deepEqual(control(), { type: "control", goal: null, loop: null });
});

test("the chat's reply speed is Hermes's own figure, and none before the model answered", async () => {
  const { live, shown } = setup({ model: "m", usage: { avg_tps: 41.3 } }, null);
  await live.refreshInfo();
  assert.equal(shown()?.tokensPerSecond, 41.3);
  const fresh = setup({ model: "m", usage: { avg_tps: null } }, null);
  await fresh.live.refreshInfo();
  assert.equal(fresh.shown()?.tokensPerSecond, undefined);
});

test("the running turn is its sender's, and a turn the Bot starts itself is no one's", () => {
  const { live, send, told } = setup({}, null);
  live.expectTurn({ id: "person:a", name: "Ayşe" });
  send({ type: "turn.start", sessionId: "s1" });
  assert.equal(live.turnAuthor, "person:a");
  const started = told.findLast((event) => event.type === "turn.start");
  assert.deepEqual(started?.type === "turn.start" && started.by, { id: "person:a", name: "Ayşe" });
  send({ type: "turn.complete", sessionId: "s1", text: "", status: "complete" });
  assert.equal(live.turnAuthor, null);
  send({ type: "turn.start", sessionId: "s1", origin: "async_delegation_complete" });
  assert.equal(live.turnAuthor, null);
});

test("a person's message reaches an app opened during its turn, and leaves once the turn ends", () => {
  const { live, send } = setup({}, null);
  send({ type: "turn.start", sessionId: "s1" });
  live.said({
    type: "said",
    id: "m1",
    text: "Ship it",
    author: { name: "Ayşe", id: "person:a" },
    at: 1,
    mode: "sent",
  });
  assert.ok(live.snapshot().some((event) => event.type === "said" && event.id === "m1"));
  send({ type: "turn.complete", sessionId: "s1", text: "", status: "complete" });
  assert.ok(!live.snapshot().some((event) => event.type === "said"));
});

test("a background result that comes back before its request is recorded keeps both", async () => {
  const { live, send } = setup({}, null);
  send({ type: "background", sessionId: "s1", taskId: "bg_1", text: "Done: 3 items low." });
  live.backgroundAsked({ id: "bg_1", request: "Check the stock", at: 5 });
  const card = live.snapshot().find((event) => event.type === "background");
  assert.ok(card?.type === "background");
  assert.equal(card.status, "done");
  assert.equal(card.text, "Done: 3 items low.");
  assert.equal(card.request, "Check the stock");
  assert.equal(card.at, 5);
});

test("a chat its plan includes says so, and the prompt cache's state comes with the usage", async () => {
  const warmUntil = 1_800_000_000;
  const { live, shown } = setup(
    { model: "m", usage: { cache_hit_pct: 82, cache_warm_until: warmUntil } },
    null,
    undefined,
    async () => ({ usd: 0, included: true }),
  );
  await live.refreshInfo();
  assert.deepEqual(
    [shown()?.costIncluded, shown()?.cacheHitPercent, shown()?.cacheWarmUntil],
    [true, 82, warmUntil * 1000],
  );
});

test("a helper lost with its gateway stops after a reconnect; one Hermes still runs goes on", async () => {
  let hermes: ((event: BotEvent) => void) | null = null;
  let running = ["h1"];
  const source: BotLiveSource = {
    subscribe: (listener) => {
      hermes = listener;
      return () => undefined;
    },
    belongsTo: () => true,
    open: () => Promise.reject(new Error("not opened in this test")),
    openAsks: () => [],
    chatInfo: async () => ({}),
    queueState: async () => ({ running: false, queued: [], started: [], lost: [] }),
    readControl: async () => ({ goal: null, loop: null }),
    resolveLost: async () => undefined,
    runningHelpers: async () => running,
  };
  const live = new BotLive(source, null, async () => null);
  const helper = { type: "helper", sessionId: "s1", goal: "Read", index: 0, count: 2 } as const;
  hermes!({ ...helper, id: "h1", phase: "start" });
  hermes!({ ...helper, id: "h2", phase: "requested" });
  hermes!({ type: "resync" });
  await settle();
  assert.deepEqual(live.helpersOut(), ["h1", "h2"]);
  running = [];
  hermes!({ type: "resync" });
  await settle();
  assert.deepEqual(live.helpersOut(), []);
});

test("a helper a limit cut off waits for its time, and one called off has stopped", async () => {
  let hermes: ((event: BotEvent) => void) | null = null;
  let waiting = [{ id: "h1", goal: "Read", at: 5_000_000 as number | null }];
  const source: BotLiveSource = {
    subscribe: (listener) => {
      hermes = listener;
      return () => undefined;
    },
    belongsTo: () => true,
    open: () => Promise.reject(new Error("not opened in this test")),
    openAsks: () => [],
    chatInfo: async () => ({}),
    queueState: async () => ({ running: false, queued: [], started: [], lost: [] }),
    readControl: async () => ({ goal: null, loop: null }),
    resolveLost: async () => undefined,
    runningHelpers: async () => [],
  };
  const live = new BotLive(
    source,
    null,
    async () => null,
    undefined,
    undefined,
    async () => waiting,
  );
  const shown = () => live.snapshot().find((event) => event.type === "helper");
  const helper = { type: "helper", sessionId: "s1", id: "h1", goal: "Read", index: 0, count: 1 };
  hermes!({ ...helper, phase: "start" } as BotEvent);
  hermes!({ ...helper, phase: "complete", status: "failed" } as BotEvent);
  await live.settleHelpers();
  assert.deepEqual([shown()?.status, shown()?.resumes], ["queued", 5_000_000]);
  assert.equal(live.helperWaits("h1"), true);
  waiting = [];
  await live.settleHelpers();
  assert.deepEqual([shown()?.status, shown()?.resumes], ["stopped", undefined]);
});

test("a chat opened while its reply waits for an answer tells the turn before the question", async () => {
  const source: BotLiveSource = {
    subscribe: () => () => undefined,
    belongsTo: () => true,
    open: async () => ({
      sessionId: "s1",
      storedSessionId: "stored",
      running: true,
      messages: [],
      todo: null,
      connection: null,
      pending: { queued: [], started: [], lost: [] },
    }),
    openAsks: () => [
      {
        kind: "approval",
        id: "a1",
        sessionId: "s1",
        choices: ["once", "deny"],
        target: "command",
        command: "ls",
      },
    ],
    chatInfo: async () => ({}),
    queueState: async () => ({ running: true, queued: [], started: [], lost: [] }),
    readControl: async () => ({ goal: null, loop: null }),
    resolveLost: async () => undefined,
    runningHelpers: async () => [],
  };
  const live = new BotLive(source, null, async () => null);
  const told: ChatEvent[] = [];
  live.subscribe((event) => told.push(event));
  await live.start();
  assert.deepEqual(
    told.map(({ type }) => type).filter((type) => type === "turn.start" || type === "ask.open"),
    ["turn.start", "ask.open"],
  );
});

const backupsOf = (told: ChatEvent[]) =>
  told.flatMap((event) => (event.type === "turn.end" ? [event.backup] : []));

test("a backup model is named in the turn it takes over and the next, until the own one answers", async () => {
  const { live, told, send } = setup({}, "claude-opus-5");
  await live.refreshInfo();
  const finish = (fallbackModel: string | null) => {
    send({ type: "session.usage", sessionId: "s1", fallbackModel });
    send({ type: "turn.complete", sessionId: "s1", text: "ok", status: "complete" });
  };
  const backup = { model: "gpt-6", usual: "claude-opus-5", reason: "limit" } as const;
  send({ type: "turn.start", sessionId: "s1" });
  send({ type: "fallback", sessionId: "s1", ...backup });
  assert.ok(live.snapshot().some((event) => event.type === "backup"));
  finish("gpt-6");
  // Hermes tells of the switch once; the reply after it names only the backup.
  send({ type: "turn.start", sessionId: "s1" });
  finish("gpt-6");
  send({ type: "turn.start", sessionId: "s1" });
  finish(null);
  assert.deepEqual(backupsOf(told), [backup, backup, undefined]);
});

test("a backup in place of a model nobody can name is not mentioned", () => {
  const { told, send } = setup({}, null);
  send({ type: "turn.start", sessionId: "s1" });
  send({ type: "session.usage", sessionId: "s1", fallbackModel: "gpt-6" });
  send({ type: "turn.complete", sessionId: "s1", text: "ok", status: "complete" });
  assert.deepEqual(backupsOf(told), [undefined]);
});
