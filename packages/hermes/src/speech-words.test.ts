import assert from "node:assert/strict";
import { test } from "node:test";

import { corrected, speechPrompt } from "./speech-words";

const words = [
  { word: "Novogent", heardAs: "nova gent" },
  { word: "Işık", heardAs: "ışik" },
  { word: "Nova", heardAs: "nova" },
  { word: "Bora", heardAs: null },
];

test("a misheard word gives way to the person's own, whole words only and in one pass", () => {
  assert.equal(
    corrected("Nova  Gent'e sor, IŞIK gelsin, novada kal", words),
    "Novogent'e sor, Işık gelsin, novada kal",
  );
  assert.equal(corrected("a.b axb", [{ word: "C", heardAs: "a.b" }]), "C axb");
});

test("the hint names every word, and none gives no hint", () => {
  assert.equal(speechPrompt(words), "Novogent, Işık, Nova, Bora.");
  assert.equal(speechPrompt([]), null);
});
