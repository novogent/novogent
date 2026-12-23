import assert from "node:assert/strict";
import { test } from "node:test";
import { plainLook } from "@novogent/avatar";

import { followMaking, type MakeStepper } from "./bot-making.ts";
import type { BotMakeEvent, BotMakeStep, BotSaved } from "./schemas/bots.ts";

const saved: BotSaved = {
  bot: {
    id: "wren",
    profileName: "wren",
    name: "Wren",
    description: "",
    hue: 140,
    template: null,
    section: null,
    model: null,
    isDefault: false,
    avatar: plainLook(),
    image: null,
  },
  look: "saved",
};

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));

/** A Bot made in two steps, each a tick of work. */
async function twoSteps(at: MakeStepper): Promise<BotSaved> {
  at("profile");
  await tick();
  at("company");
  await tick();
  return saved;
}

test("making a Bot shows its steps in order as they start, then the Bot made", async () => {
  const events: BotMakeEvent[] = [];
  for await (const event of followMaking(["profile", "company"], twoSteps, undefined))
    events.push(event);
  assert.deepEqual(events, [
    { type: "steps", steps: ["profile", "company"] },
    { type: "step", step: "profile" },
    { type: "step", step: "company" },
    { type: "made", saved },
  ]);
});

test("a failed step ends the stream with its error, and a person who leaves still gets the Bot made", async () => {
  const refused = new Error("Hermes refused this Bot.");
  const failing = followMaking(
    ["profile"],
    async (at) => {
      at("profile");
      await tick();
      throw refused;
    },
    undefined,
  );
  await assert.rejects(async () => {
    for await (const _event of failing);
  }, refused);

  let finished = false;
  const leaving = new AbortController();
  for await (const event of followMaking<BotMakeStep, BotSaved>(
    ["profile", "company"],
    async (at) => {
      const made = await twoSteps(at);
      finished = true;
      return made;
    },
    leaving.signal,
  )) {
    if (event.type === "step") leaving.abort();
  }
  assert.equal(finished, false, "the person left before the Bot was made");
  await tick();
  await tick();
  await tick();
  assert.equal(finished, true, "the Bot is made to the end anyway");
});
