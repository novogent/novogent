import assert from "node:assert/strict";
import { test } from "node:test";

import {
  QUICK_REACTION_COUNT,
  groupReactions,
  quickReactions,
  reactionExpression,
  reactionRecents,
  type ReactionStorage,
} from "./reactions.ts";

const memory = (): ReactionStorage & { values: Map<string, string> } => {
  const values = new Map<string, string>();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
  };
};

test("a reaction used on this device leads the quick row, which the defaults fill without repeats", () => {
  const defaults = quickReactions([]);
  assert.equal(defaults.length, QUICK_REACTION_COUNT);
  const recents = reactionRecents(memory());
  const chosen = defaults[4] ?? "";
  recents.remember(chosen);
  assert.deepEqual(quickReactions(recents.read()), [
    chosen,
    ...defaults.filter((each) => each !== chosen),
  ]);
});

test("each quick reaction has an expression of its own, with or without its variation selector", () => {
  const defaults = quickReactions([]);
  const felt = defaults.map(reactionExpression);
  assert.equal(new Set(felt).size, defaults.length);
  assert.deepEqual(
    defaults.map((emoji) => reactionExpression(emoji.replace("\uFE0F", ""))),
    felt,
  );
  assert.equal(reactionExpression("x"), "wink");
});

test("storage that refuses or holds something else reads as no recent reactions", () => {
  const refusing: ReactionStorage = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("denied");
    },
  };
  const defaults = quickReactions([]);
  assert.deepEqual(reactionRecents(refusing).remember(defaults[0] ?? ""), [defaults[0]]);
  assert.deepEqual(reactionRecents(refusing).read(), []);
  const odd = memory();
  odd.values.set("novogent:reaction-recent", JSON.stringify(["love", 4, "x".repeat(40)]));
  assert.deepEqual(reactionRecents(odd).read(), []);
});

test("the person and the Bot giving the same emoji group into one mark that is the person's", () => {
  const [first = "", second = ""] = quickReactions([]);
  assert.deepEqual(
    groupReactions([
      { emoji: first, author: "agent" },
      { emoji: second, author: "user" },
    ]),
    [
      { emoji: first, authors: ["agent"], mine: false },
      { emoji: second, authors: ["user"], mine: true },
    ],
  );
  assert.deepEqual(
    groupReactions([
      { emoji: first, author: "agent" },
      { emoji: first, author: "user" },
    ]),
    [{ emoji: first, authors: ["agent", "user"], mine: true }],
  );
});
