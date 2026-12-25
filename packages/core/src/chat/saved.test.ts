import assert from "node:assert/strict";
import { test } from "node:test";

import type { SavedMessage } from "@novogent/api/schemas/saved-messages";

import { savedFor, savedName, savedQuery, searchSaved, withSaved } from "./saved.ts";

const saved = (name: string, text: string, botId: string | null = null): SavedMessage => ({
  id: name,
  name,
  text,
  botId,
  shared: false,
  position: 0,
  by: null,
});

test("a saved message is called by its first words and found by any of its words", () => {
  assert.equal(savedName("\nCheck the tone.\nKeep it short."), "Check the tone.");
  assert.ok(savedName("word ".repeat(40)).endsWith("word…"));
  const all = [saved("Üslup", "Kısa yaz"), saved("Tone", "Keep it short", "ada")];
  assert.deepEqual(
    searchSaved(all, "uslup kisa").map(({ name }) => name),
    ["Üslup"],
  );
  assert.deepEqual(searchSaved(all, "nothing"), []);
  assert.equal(savedFor(all, "bora").length, 1);
});

test("the box takes the words after what was typed, and a path looks for nothing", () => {
  assert.equal(withSaved("", "Keep it short"), "Keep it short");
  assert.equal(withSaved("The offer: ", "Keep it short"), "The offer:\n\nKeep it short");
  assert.equal(savedQuery("/üsl"), "üsl");
  assert.equal(savedQuery("/etc/hosts"), null);
  assert.equal(savedQuery("words"), null);
});
