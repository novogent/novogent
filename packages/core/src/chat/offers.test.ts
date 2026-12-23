import assert from "node:assert/strict";
import { test } from "node:test";

import type { SettingChoice, SettingsOffer } from "@novogent/api/schemas/settings-offers";

import { EMPTY_OFFER_DRAFT, offerCardView, offerChoices, offeredSpend } from "./offers.ts";

const suggested: SettingChoice[] = [
  { setting: "answerLength", value: "short" },
  { setting: "spendLimit", value: 12.5 },
];

const waiting: SettingsOffer = {
  state: "waiting",
  revision: "d096388a-24aa-4ca2-bd56-1c118254fb24",
  reason: "You like it brief",
  suggested,
  current: [],
  allowed: true,
};

test("the card is a form until its person answered, and stays open when a setting was not saved", () => {
  assert.equal(offerCardView(undefined, null).kind, "hidden");
  assert.equal(offerCardView(waiting, null).kind, "form");
  const again = offerCardView(waiting, { outcome: "failed" });
  assert.ok(again.kind === "form" && again.failed);
  assert.equal(offerCardView(waiting, { outcome: "applied" }).kind, "applied");
  assert.equal(offerCardView({ state: "answered", outcome: "declined" }, null).kind, "declined");
  assert.equal(offerCardView({ ...waiting, allowed: false }, null).kind, "forbidden");
});

test("the person's changes replace the Bot's suggestion, and a limit that is no amount applies nothing", () => {
  assert.deepEqual(offerChoices(suggested, EMPTY_OFFER_DRAFT), suggested);
  assert.equal(offeredSpend(12.5, EMPTY_OFFER_DRAFT), "12.50");
  assert.deepEqual(
    offerChoices(suggested, {
      choices: { answerLength: { setting: "answerLength", value: "detailed" } },
      spend: "1.200,50",
    }),
    [
      { setting: "answerLength", value: "detailed" },
      { setting: "spendLimit", value: 1200.5 },
    ],
  );
  assert.equal(offerChoices(suggested, { choices: {}, spend: "a lot" }), null);
});
