import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, type BotChat } from "@novogent/hermes";

import { ToolRefusal } from "./desk";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { askTeammate } from "./teammates";

/** A hub that serves no gateway: the Bots, the Bot Chat and the delivery are stood in for. */
async function hub(t: TestContext, namesakes = false) {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hermes = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  const names = ["default", "ada", "bora"];
  if (namesakes) names.push("other");
  await bindTestProfiles(store.db, hermes, names);
  const snapshot = await hermes.discover();
  for (const { profile } of snapshot.profiles) {
    if (profile.name === "ada") profile.display_name = "Ada";
    if (namesakes && (profile.name === "bora" || profile.name === "other"))
      profile.display_name = "Bora";
  }
  hermes.discover = async () => snapshot;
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
  return {
    hermes: () => Promise.resolve(hermes),
    delivered,
    ada: botIdOf(hermes, "ada"),
    bora: botIdOf(hermes, "bora"),
  };
}

test("a question from a topic reaches the teammate signed by the asking Bot and brings back its reply", async (t) => {
  const { hermes, delivered, ada, bora } = await hub(t);
  const answer = await askTeammate(
    hermes,
    ada,
    { teammate: "@Bora", message: "When is the launch?" },
    "a-topic",
  );
  assert.deepEqual(answer, { teammate: bora, reply: "Tuesday." });
  assert.deepEqual(delivered, ["Message from Ada (@ada): When is the launch?"]);
});

test("an unknown teammate, the Bot itself and a question from the Bot Chat are refused", async (t) => {
  const { hermes, delivered, ada, bora } = await hub(t);
  await assert.rejects(
    askTeammate(hermes, "ada", { teammate: bora, message: "?" }, null),
    (error: unknown) => error instanceof ToolRefusal && /asking Bot/.test(error.message),
  );
  await assert.rejects(
    askTeammate(hermes, ada, { teammate: "cem", message: "?" }, null),
    (error: unknown) =>
      error instanceof ToolRefusal && /Teammates: @default, @bora\./.test(error.message),
  );
  await assert.rejects(
    askTeammate(hermes, ada, { teammate: "Ada", message: "?" }, null),
    ToolRefusal,
  );
  await assert.rejects(
    askTeammate(hermes, ada, { teammate: "bora", message: "?" }, "chat-stored"),
    (error: unknown) => error instanceof ToolRefusal && /message_agent/.test(error.message),
  );
  assert.deepEqual(delivered, []);
});

test("namesakes require a handle and cannot intercept a different Bot's handle", async (t) => {
  const { hermes, delivered, ada, bora } = await hub(t, true);
  await assert.rejects(
    askTeammate(hermes, ada, { teammate: "Bora", message: "?" }, "ambiguous"),
    (error: unknown) => error instanceof ToolRefusal && /Several Bots/.test(error.message),
  );
  assert.equal(delivered.length, 0);
  for (const teammate of ["@bora", bora]) {
    const answer = await askTeammate(hermes, ada, { teammate, message: "?" }, "ambiguous");
    assert.equal(answer.teammate, bora);
  }
  assert.equal(delivered.length, 2);
});

test("a fourth question to the same teammate from one chat within half an hour is refused", async (t) => {
  const { hermes, delivered, ada } = await hub(t);
  const ask = (now: number) =>
    askTeammate(hermes, ada, { teammate: "bora", message: "Done?" }, "a-card", 1000, now);
  for (const now of [0, 60_000, 120_000]) await ask(now);
  await assert.rejects(
    ask(180_000),
    (error: unknown) => error instanceof ToolRefusal && /3 times/.test(error.message),
  );
  await ask(31 * 60_000);
  assert.equal(delivered.length, 4);
});
