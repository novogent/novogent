import assert from "node:assert/strict";
import { test } from "node:test";

import { setupBots } from "./setup";

// Rows shaped like the development Hermes's answers: `profiles.list` and the per-profile totals of
// /api/profiles/sessions (Hermes 0.23.4).

test("the main Bot leads, then the Bots people talked with most", () => {
  const bots = setupBots(
    [{ name: "ada" }, { name: "bora" }, { name: "default", is_default: true }, { name: "cem" }],
    { default: 0, ada: 2, bora: 5, cem: 2 },
  );
  assert.deepEqual(bots, [
    { id: "default", chats: 0 },
    { id: "bora", chats: 5 },
    { id: "ada", chats: 2 },
    { id: "cem", chats: 2 },
  ]);
});

test("a Bot Hermes could not count has no conversations", () => {
  assert.deepEqual(setupBots([{ name: "default", is_default: true }, { name: "ada" }], {}), [
    { id: "default", chats: 0 },
    { id: "ada", chats: 0 },
  ]);
});
