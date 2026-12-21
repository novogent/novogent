import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesHub, type BotChat } from "@novogent/hermes";

import { ToolRefusal } from "./desk";
import { askTeammate } from "./teammates";

/** A hub that serves no gateway: the Bots, the Bot Chat and the delivery are stood in for. */
function hub() {
  const hermes = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  hermes.listBots = () => Promise.resolve([{ name: "ada", display_name: "Ada" }, { name: "bora" }]);
  const chat: BotChat = {
    sessionId: "chat-runtime",
    storedSessionId: "chat-stored",
    running: false,
    messages: [],
    todo: null,
    connection: null,
    pending: { queued: [], started: [], lost: [] },
  };
  hermes.bot("ada").openBotChat = () => Promise.resolve(chat);
  const delivered: string[] = [];
  hermes.bot("bora").relayDelivery = (delivery) => {
    delivered.push(delivery.message);
    return Promise.resolve({ status: "settled", reply: "Tuesday." });
  };
  return { hermes: () => Promise.resolve(hermes), delivered };
}

test("a question from a topic reaches the teammate signed by the asking Bot and brings back its reply", async () => {
  const { hermes, delivered } = hub();
  const answer = await askTeammate(
    hermes,
    "ada",
    { teammate: "@Bora", message: "When is the launch?" },
    "a-topic",
  );
  assert.deepEqual(answer, { teammate: "bora", reply: "Tuesday." });
  assert.deepEqual(delivered, ["Message from Ada (@ada): When is the launch?"]);
});

test("an unknown teammate, the Bot itself and a question from the Bot Chat are refused", async () => {
  const { hermes, delivered } = hub();
  await assert.rejects(
    askTeammate(hermes, "ada", { teammate: "cem", message: "?" }, null),
    (error: unknown) => error instanceof ToolRefusal && /Teammates: @bora\./.test(error.message),
  );
  await assert.rejects(
    askTeammate(hermes, "ada", { teammate: "Ada", message: "?" }, null),
    ToolRefusal,
  );
  await assert.rejects(
    askTeammate(hermes, "ada", { teammate: "bora", message: "?" }, "chat-stored"),
    (error: unknown) => error instanceof ToolRefusal && /message_agent/.test(error.message),
  );
  assert.deepEqual(delivered, []);
});

test("namesakes require a handle and cannot intercept a different Bot's handle", async () => {
  const { hermes, delivered } = hub();
  const local = await hermes();
  local.listBots = async () => [
    { name: "ada" },
    { name: "other", display_name: "Bora" },
    { name: "bora", display_name: "Bora" },
  ];
  await assert.rejects(
    askTeammate(hermes, "ada", { teammate: "Bora", message: "?" }, "ambiguous"),
    (error: unknown) => error instanceof ToolRefusal && /Several Bots/.test(error.message),
  );
  assert.equal(delivered.length, 0);
  const answer = await askTeammate(hermes, "ada", { teammate: "@bora", message: "?" }, "ambiguous");
  assert.equal(answer.teammate, "bora");
  assert.equal(delivered.length, 1);
});

test("a fourth question to the same teammate from one chat within half an hour is refused", async () => {
  const { hermes, delivered } = hub();
  const ask = (now: number) =>
    askTeammate(hermes, "ada", { teammate: "bora", message: "Done?" }, "a-card", 1000, now);
  for (const now of [0, 60_000, 120_000]) await ask(now);
  await assert.rejects(
    ask(180_000),
    (error: unknown) => error instanceof ToolRefusal && /3 times/.test(error.message),
  );
  await ask(31 * 60_000);
  assert.equal(delivered.length, 4);
});
