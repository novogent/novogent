import assert from "node:assert/strict";
import { test } from "node:test";

import { loadFixedT } from "@novogent/i18n/catalog";
import { directionOf, joinList, nearestLanguage } from "@novogent/i18n/languages";

test("a list takes the comma of the script its language is written in", () => {
  const joined = ["tr", "ja", "zh-Hans", "ar", "am"].map((each) => joinList(["Ada", "Bora"], each));
  assert.deepEqual(joined, ["Ada, Bora", "Ada、Bora", "Ada、Bora", "Ada، Bora", "Ada፣ Bora"]);
});

test("a number in a text takes the digits of the language, and a port keeps 0 to 9", async () => {
  const { t } = await loadFixedT("fa");
  const defaultValue = "{{count}} {{count, number}} {{port}}";
  const written = t("absent" as "common.app", { defaultValue, count: 1200, port: 5734 });
  assert.equal(written, "۱۲۰۰ ۱٬۲۰۰ 5734");
});

test("a person's languages find the nearest one Novogent speaks, in a script they read", () => {
  const supported = ["en", "es", "pt-BR", "zh-Hans"];
  assert.equal(nearestLanguage(["pt-PT"], supported), "pt-BR");
  assert.equal(nearestLanguage(["zh-TW", "es-MX"], supported), "es");
  assert.equal(nearestLanguage(["not a tag", "xx"], supported), null);
  const europe = ["pt-BR", "pt-PT", "nb", "sr-Latn"];
  assert.deepEqual(
    ["pt", "pt-BR", "pt-AO", "no", "nn-NO", "sr-RS", "sr-Latn-RS"].map((tag) =>
      nearestLanguage([tag], europe),
    ),
    ["pt-BR", "pt-BR", "pt-PT", "nb", "nb", "sr-Latn", "sr-Latn"],
  );
  assert.deepEqual(["ar", "fa", "ur", "he", "tr", "zh-Hans"].map(directionOf), [
    "rtl",
    "rtl",
    "rtl",
    "rtl",
    "ltr",
    "ltr",
  ]);
});
