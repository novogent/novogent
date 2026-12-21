import { attributeHistory } from "./identity";
import { toHistoryItems } from "../live/mapping";
import { historyResult } from "./history-actions";
import { enrollmentFixture } from "./enrollment.fixtures";
import { recordPause } from "./pause";
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, type BotChat } from "@novogent/hermes";

import { ToolRefusal } from "./desk";
import { botIdOf } from "./identity";
import { bindTestProfiles } from "./identity.fixtures";
import { askTeammate } from "./teammates";

function running(hub: HermesHub) {
  hub.api.request = async (method, path, input) => {
    assert.equal(method, "GET");
    assert.equal(path, "/api/profiles");
    return input.schema.parse({
      profiles: [{ name: "default", path: "/nonexistent", is_default: true }],
    });
  };
}

/** A hub that serves no gateway: the Bots, the Bot Chat and the delivery are stood in for. */
async function hub(t: TestContext, namesakes = false) {
  const store = createTestDatabase();
  t.after(() => store.close());
  const hermes = new HermesHub({
    install: { bin: "/nonexistent", agentDir: "/nonexistent", home: "/nonexistent" },
  });
  running(hermes);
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
    hermes: { db: store.db, hermes: () => Promise.resolve(hermes) },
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

test("a name shared across homes requires its company ID and only its owner reads the question", async (t) => {
  const { db, installations, connect, roster, second } = await enrollmentFixture(t);
  const first = await installations.resolve();
  running(first);
  running(second);
  const home = await installations.attachRemote(connect());
  const [a, b] = await roster();
  assert.ok(a && b && a.id !== b.id);
  const source = { db, hermes: installations.resolve, installations };
  const question = (teammate: string, session = "main") =>
    askTeammate(source, a.id, { teammate, message: "Tomorrow?" }, session, 1000);
  first.bot("default").relayDelivery = () => assert.fail("wrong home");
  const deliveries = new Set<string>();
  let original = "";
  second.bot("default").relayDelivery = async (delivery) => {
    assert.equal(delivery.from.profile, a.id);
    assert.ok(delivery.message.includes(`(@${a.id})`));
    deliveries.add(delivery.id);
    original = delivery.message;
    return { status: "settled", reply: "Yes." };
  };
  await assert.rejects(question("@default"), /Several Bots/);
  for (const session of ["main", "topic"])
    assert.deepEqual(await question("@" + b.id, session), { teammate: b.id, reply: "Yes." });
  assert.equal(deliveries.size, 2);
  const read = async (recipient: string, text: string, timestamp = Date.now()) => {
    const row = toHistoryItems({ role: "user", timestamp, text }, 1);
    const page = historyResult.parse({ op: "history", items: row, cursor: null });
    assert.equal(page.op, "history");
    const [item] = await attributeHistory(db, home, page.items, recipient);
    assert.ok(item?.kind === "message");
    assert.equal(item.text, text.endsWith("!") ? "Tomorrow?!" : "Tomorrow?");
    return item.teammate;
  };
  assert.equal(await read(b.id, original), a.id);
  assert.equal(await read(a.id, original), undefined);
  assert.equal(await read(b.id, original + "!"), undefined);
  assert.equal(await read(b.id, original, 1), undefined);
  await recordPause(db, { kind: "bot", id: a.id }, true, Date.now());
  await assert.rejects(question(b.id), /on hold/);
  await installations.disconnect(home);
  await assert.rejects(question(b.id));
  assert.equal(deliveries.size, 2);
});
