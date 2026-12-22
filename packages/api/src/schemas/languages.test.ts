import assert from "node:assert/strict";
import { test } from "node:test";

import { directionOf, nearestLanguage } from "@novogent/i18n/languages";

test("a person's languages find the nearest one Novogent speaks, in a script they read", () => {
  const supported = ["en", "es", "pt-BR", "zh-Hans"];
  assert.equal(nearestLanguage(["pt-PT"], supported), "pt-BR");
  assert.equal(nearestLanguage(["zh-TW", "es-MX"], supported), "es");
  assert.equal(nearestLanguage(["not a tag", "xx"], supported), null);
  assert.deepEqual(["ar", "fa", "ur", "he", "tr", "zh-Hans"].map(directionOf), [
    "rtl",
    "rtl",
    "rtl",
    "rtl",
    "ltr",
    "ltr",
  ]);
});
