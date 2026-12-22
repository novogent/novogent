import assert from "node:assert/strict";
import { test } from "node:test";

import { speechLanguageOf } from "./speech-language.ts";

test("speech follows the interface language without its region or script", () => {
  assert.equal(speechLanguageOf(null, "pt-BR"), "pt");
  assert.equal(speechLanguageOf(null, "zh-Hans"), "zh");
  assert.equal(speechLanguageOf(null, "nb"), "no");
});

test("a language the voices do not know is left for the service to hear", () => {
  assert.equal(speechLanguageOf(null, "yo"), "auto");
});
