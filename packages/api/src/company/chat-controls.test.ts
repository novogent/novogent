import assert from "node:assert/strict";
import { test } from "node:test";

import { CommandRefused, HermesHub } from "@novogent/hermes";

import { connectionLive } from "../live/bot-live";
import { commandKind, controlAction, controlResult, executeControl } from "./chat-controls";

function home() {
  const hub = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  const bot = hub.bot("ada");
  bot.subscribe = () => () => undefined;
  return { hub, bot };
}

test("the host accepts no profile override and requires an explicit chat", () => {
  const action = { op: "stopHelper", helperId: "h" };
  assert.equal(controlAction.safeParse(action).success, false);
  assert.equal(controlAction.safeParse({ ...action, topic: null, profile: "bora" }).success, false);
  assert.equal(controlAction.safeParse({ ...action, topic: "../other" }).success, false);
  assert.equal(controlResult.safeParse({ op: "stopHelper", sessionId: "other" }).success, false);
  assert.equal(
    controlResult.safeParse({
      op: "command",
      outcome: { action: "show", text: "ok", sessionId: "other" },
    }).success,
    false,
  );
});

test("a reaction stays with one topic even on two homes with identical profile and topic names", async () => {
  const { hub, bot } = home();
  const other = home();
  const events: unknown[] = [];
  connectionLive(hub, bot, "topic").subscribe((event) => events.push(event));
  connectionLive(hub, bot, null).subscribe(() => assert.fail("Bot Chat received a topic event"));
  connectionLive(other.hub, other.bot, "topic").subscribe(() => assert.fail("Wrong home"));
  bot.react = async (target, emoji, topic) => {
    assert.deepEqual(target, { newestRole: "assistant" });
    assert.equal(emoji, null);
    assert.equal(topic, "topic");
    return { rowId: 7, reactions: [] };
  };
  const reply = await executeControl(hub, "ada", { op: "react", topic: "topic", emoji: null });
  assert.deepEqual(reply, { op: "react", rowId: 7, reactions: [] });
  assert.deepEqual(events, [{ type: "reaction", rowId: 7, reactions: [] }]);
});

test("a process may be stopped only in the chat that lists it", async () => {
  const { hub, bot } = home();
  const stopped: unknown[] = [];
  bot.runningProcesses = async (topic) =>
    topic === "topic" ? [{ session_id: "job", status: "running" }] : [];
  bot.killProcess = async (id, topic) => {
    stopped.push({ id, topic });
  };
  const action = { op: "stopProcess", processId: "job" } as const;
  assert.deepEqual(await executeControl(hub, "ada", { ...action, topic: null }), {
    op: "stopProcess",
    stopped: false,
  });
  assert.deepEqual(await executeControl(hub, "ada", { op: "processes", topic: "topic" }), {
    op: "processes",
    processes: [{ id: "job", command: null }],
  });
  assert.deepEqual(await executeControl(hub, "ada", { ...action, topic: "topic" }), {
    op: "stopProcess",
    stopped: true,
  });
  assert.deepEqual(stopped, [{ id: "job", topic: "topic" }]);
});

test("the host filters the command catalog and refuses a direct reset before dispatch", async () => {
  const { hub, bot } = home();
  bot.commands = async () => ({
    pairs: [
      ["/reset", "Reset"],
      ["/goal", "Goal"],
      ["/shell", "Shell"],
      ["/find", "Find (usage: word)"],
    ],
    commands: { "/shell": { desktop: "terminal" } },
  });
  bot.dispatchCommand = async (name, arg, topic) => {
    assert.deepEqual({ name, arg, topic }, { name: "find", arg: "word", topic: "topic" });
    return { type: "send", message: "Found", notice: "  Result  " };
  };
  assert.deepEqual(await executeControl(hub, "ada", { op: "commands", topic: "topic" }), {
    op: "commands",
    commands: [{ name: "find", description: "Find", takesArgument: true, kind: "skill" }],
  });
  const command = { op: "command", topic: "topic", arg: " word " } as const;
  assert.deepEqual(await executeControl(hub, "ada", { ...command, name: "RESET" }), {
    op: "command",
    outcome: "unavailable",
  });
  assert.deepEqual(await executeControl(hub, "ada", { ...command, name: "find" }), {
    op: "command",
    outcome: { action: "send", text: "Found", notice: "Result" },
  });
  bot.dispatchCommand = async (name) => {
    throw new CommandRefused(name);
  };
  assert.deepEqual(await executeControl(hub, "ada", { ...command, name: "loop", arg: "1h /x" }), {
    op: "command",
    outcome: "unavailable",
  });
});

test("only a name Hermes registers nowhere else counts as a skill", () => {
  const catalog = {
    pairs: [
      ["/tools", "Manage tools"],
      ["/deploy", "exec: ./deploy.sh"],
      ["/tone", "House tone"],
    ] as [string, string][],
    commands: { "/tools": {}, "/set-home": {} },
    categories: [{ name: "User commands", pairs: [["/deploy", ""]] as [string, string][] }],
  };
  const kinds = ["TOOLS", "set_home", "deploy", "tone", "etc"].map((n) => commandKind(catalog, n));
  assert.deepEqual(kinds, ["setting", "setting", "setting", "skill", "unknown"]);
  assert.equal(commandKind({ pairs: catalog.pairs }, "tone"), "setting", "no registry to tell by");
});

test("helper cancellation, goal control and ask-first changes address the selected topic", async () => {
  const { hub, bot } = home();
  const calls: unknown[] = [];
  bot.interruptHelper = async (id, topic) => {
    calls.push([id, topic]);
  };
  bot.control = async (target, action, topic) => {
    calls.push([target, action, topic]);
  };
  bot.setAskFirst = async (on, topic) => {
    calls.push([on, topic]);
  };
  connectionLive(hub, bot, "topic").refreshInfo = async () => {
    calls.push("refreshed");
  };
  await executeControl(hub, "ada", { op: "stopHelper", helperId: "h", topic: "topic" });
  await executeControl(hub, "ada", {
    op: "control",
    target: "goal",
    action: "pause",
    topic: "topic",
  });
  await executeControl(hub, "ada", { op: "setAskFirst", on: true, topic: "topic" });
  assert.deepEqual(calls, [
    ["h", "topic"],
    ["goal", "pause", "topic"],
    [true, "topic"],
    "refreshed",
  ]);
});

test("words for a helper reach the one named, and one that has ended says so", async () => {
  const { hub, bot } = home();
  bot.steerHelper = async (id, text, topic) => {
    assert.deepEqual([text, topic], ["Only vegetarian ones", "topic"]);
    return id === "at-work";
  };
  const tell = (helperId: string) =>
    executeControl(hub, "ada", {
      op: "tellHelper",
      helperId,
      text: "Only vegetarian ones",
      topic: "topic",
    });
  assert.deepEqual(await tell("at-work"), { op: "tellHelper", taken: true });
  assert.deepEqual(await tell("ended"), { op: "tellHelper", taken: false });
});

test("ask-first reads the selected runtime session and honors a profile-wide refusal", async () => {
  const { hub, bot } = home();
  bot.open = async (topic) => {
    assert.equal(topic, "topic");
    return {
      sessionId: "runtime",
      storedSessionId: "topic",
      running: false,
      messages: [],
      todo: null,
      connection: null,
      pending: { queued: [], started: [], lost: [] },
    };
  };
  let mode = "off";
  bot.call = async (method, params, schema) => {
    assert.equal(method, "config.get");
    assert.equal(params.session_id, "runtime");
    return schema.parse({ value: params.key === "approvals.mode" ? mode : true });
  };
  const action = { op: "askFirst", topic: "topic" } as const;
  assert.deepEqual(await executeControl(hub, "ada", action), {
    op: "askFirst",
    state: "everywhere-off",
  });
  mode = "prompt";
  assert.deepEqual(await executeControl(hub, "ada", action), { op: "askFirst", state: "off" });
});
