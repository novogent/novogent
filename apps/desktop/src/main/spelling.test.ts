import assert from "node:assert/strict";
import { test } from "node:test";

import { spellingLanguages } from "./spelling.ts";

const AVAILABLE = ["de", "de-DE", "en-GB", "en-US", "es", "es-ES", "pt-BR", "sr", "tr"];

test("the person's language and the computer's are both checked", () => {
  assert.deepEqual(spellingLanguages("tr", ["en-US"], AVAILABLE), ["tr", "en-US"]);
  assert.deepEqual(spellingLanguages("en", ["tr-TR", "de-AT"], AVAILABLE), ["en-US", "tr", "de"]);
  assert.deepEqual(spellingLanguages("pt-BR", ["pt-BR"], AVAILABLE), ["pt-BR"]);
});

test("the computer decides which English it is", () => {
  assert.deepEqual(spellingLanguages("en", ["en-GB"], AVAILABLE), ["en-GB"]);
  assert.deepEqual(spellingLanguages("en", ["en-IE"], AVAILABLE), ["en-US"]);
});

test("a language without a dictionary, in another script or that does not read is left out", () => {
  assert.deepEqual(spellingLanguages("ja", ["sr-Latn-RS", "C_", "tr"], AVAILABLE), ["tr"]);
  assert.deepEqual(spellingLanguages("ja", [], AVAILABLE), []);
});
