import assert from "node:assert/strict";
import { test } from "node:test";

import { apart } from "@novogent/hermes";

import { testGrant, testPerson } from "../access/access.fixtures";
import { NotKeptApart, requireApart } from "./apart";
import { enrollmentFixture } from "./enrollment.fixtures";

test("a second person's turn waits until the Bot's Hermes keeps people apart", async (t) => {
  const { db, installations, roster } = await enrollmentFixture(t);
  const hub = await installations.resolve();
  const [bot] = await roster();
  assert.ok(bot);
  const source = { db, installations, hermes: installations.resolve };
  let asked = 0;
  hub.api.request = async () => {
    asked += 1;
    throw new Error("Hermes is away");
  };
  // The fixture's owner already works with the Bot.
  await testPerson(db, "mert");
  await testGrant(db, "mert", bot.id, "manage");
  await requireApart(source, bot.id);
  assert.equal(asked, 0, "managing puts no words in front of the Bot");

  await testGrant(db, "mert", bot.id, "message");
  await assert.rejects(requireApart(source, bot.id), NotKeptApart);
  assert.ok(asked > 0);

  const config = {
    memory: { memory_enabled: false, user_profile_enabled: false },
    auxiliary: { background_review: { enabled: false } },
    plugins: { entries: { novogent: { settings: { kept_apart: "on" } } } },
  };
  hub.api.request = async (_method, _path, input) => input.schema.parse(config);
  assert.equal(await apart.isKeptApart(hub.api, "default"), true);
  await requireApart(source, bot.id);
});
