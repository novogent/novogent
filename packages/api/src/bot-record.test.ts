import assert from "node:assert/strict";
import { test } from "node:test";

import { defaultAvatar, plainLook } from "@novogent/avatar";
import type { HermesProfile } from "@novogent/hermes";
import { hexHue } from "@novogent/tokens";

import { hueHex, lookRecords, setupRecords, toBot } from "./bot-record";

import type { BotAvatar } from "./schemas/bots";
import { thinkingOf } from "./schemas/models";

const profile = (extra: Partial<HermesProfile> = {}): HermesProfile => ({
  name: "mira",
  is_default: false,
  model: "novogent-fake-1",
  description: "Plans and schedules",
  display_name: "",
  ...extra,
});

test("a profile without Novogent's records is a Bot named after its profile, with no hue", () => {
  const bot = toBot(profile());
  assert.equal(bot.name, "mira");
  assert.equal(bot.profileName, "mira");
  assert.equal(bot.hue, null);
  assert.equal(bot.template, null);
  assert.equal(bot.description, "Plans and schedules");
});

test("a Bot wears the look it was given, else the one its id picks", () => {
  assert.deepEqual(toBot(profile()).avatar, defaultAvatar("mira"));
  const cat: BotAvatar = { ...plainLook("cat"), tune: { earSize: 0.9 }, color: "#e5536b" };
  const given = profile({ ui_meta: { novogent: { hue: 40, avatar: cat } } });
  assert.deepEqual(toBot(given).avatar, cat);
  const sparse = profile({ ui_meta: { novogent: { avatar: { shape: "cat", skin: "2101" } } } });
  assert.deepEqual(
    toBot(sparse).avatar,
    { ...plainLook("cat"), skin: "2101" },
    "the rest is plain",
  );
  const edited = lookRecords(given, { name: "Mira", hue: 50, template: null });
  assert.deepEqual(edited.novogent?.avatar, cat, "an edit without a look keeps it");
  assert.equal(edited["hermes-bots"]?.color, "#e5536b", "Bot Mode's colour is the look's own");
  for (const wrong of [{ skin: "1410" }, { tune: { petals: 5 } }, { tune: { earSize: 9 } }]) {
    const broken = { novogent: { avatar: { ...cat, ...wrong } } };
    assert.deepEqual(toBot(profile({ ui_meta: broken })).avatar, defaultAvatar("mira"));
  }
});

test("a Bot with a picture is served at an address that changes with each new picture", () => {
  assert.equal(toBot(profile()).image, null, "no picture: it wears its drawing");
  const fromAnotherApp = toBot(profile({ has_avatar: true }));
  assert.equal(fromAnotherApp.image, "/bot-images/mira?v=0");
  const set = profile({ has_avatar: true, ui_meta: { novogent: { hue: 40, image: 1700 } } });
  assert.equal(toBot(set).image, "/bot-images/mira?v=1700");
  assert.equal(
    toBot({ ...set, has_avatar: false }).image,
    null,
    "a stamp without the picture is no picture",
  );

  const kept = lookRecords(set, { name: "Mira", hue: 40, template: null });
  assert.equal(kept.novogent?.image, 1700, "an edit that leaves the picture keeps its stamp");
  const replaced = lookRecords(set, { name: "Mira", hue: 40, template: null, image: 1800 });
  assert.equal(replaced.novogent?.image, 1800);
  const removed = lookRecords(set, { name: "Mira", hue: 40, template: null, image: null });
  assert.equal("image" in (removed.novogent ?? {}), false, "taking it off drops the stamp");
});

test("the name, hue, template and section come from Bot Mode's and Novogent's records", () => {
  const bot = toBot(
    profile({
      description: "Mira — Plans and schedules",
      ui_meta: {
        "hermes-bots": { title: "Mira", color: hueHex(165), sectionName: "Office" },
        novogent: { hue: 166, template: "planner" },
      },
    }),
  );
  assert.equal(bot.name, "Mira");
  assert.equal(bot.hue, 166, "Novogent's exact hue wins over the colour");
  assert.equal(bot.template, "planner");
  assert.equal(bot.section, "Office");
  assert.equal(bot.description, "Plans and schedules", "Bot Mode's name prefix is dropped");
});

test("a colour another app wrote reads back as its hue; greys and junk give none", () => {
  for (const hue of [15, 65, 140, 190, 265, 300]) {
    const back = hexHue(hueHex(hue));
    assert.ok(back !== null && Math.abs(back - hue) <= 2, `${hue} came back as ${back}`);
  }
  assert.equal(hexHue("#808080"), null);
  assert.equal(hexHue("blue"), null);
  const bot = toBot(profile({ ui_meta: { "hermes-bots": { color: hueHex(40) } } }));
  assert.ok(bot.hue !== null && Math.abs(bot.hue - 40) <= 2);
});

test("saving a look keeps what other apps wrote in the same records", () => {
  const records = lookRecords(
    profile({
      ui_meta: {
        "hermes-bots": { title: "Old", sectionId: "s1", created: 5 },
        novogent: { hue: 1, template: "coder", extra: true },
      },
    }),
    { name: "New", hue: 240, template: null },
  );
  assert.deepEqual(records["hermes-bots"], {
    title: "New",
    sectionId: "s1",
    created: 5,
    color: hueHex(240),
  });
  assert.deepEqual(records.novogent, { hue: 240, extra: true }, "a cleared template is removed");
  assert.equal(
    typeof lookRecords(null, { name: "A", hue: 0, template: null })["hermes-bots"]?.created,
    "number",
  );
});

test("a Bot made by chat is setting up until it names itself, and an edit names it again", () => {
  const made = profile({
    name: "new-bot",
    ui_meta: setupRecords(null, { name: "New Bot", hue: 30 }),
  });
  const waiting = toBot(made);
  assert.equal(waiting.name, "New Bot");
  assert.equal(waiting.settingUp, true);

  const named = toBot({ ...made, display_name: "Scout", description: "Watches the news" });
  assert.equal(named.name, "Scout", "the name it gave itself wins over the one it was made with");
  assert.equal(named.settingUp, undefined);
  assert.equal(named.description, "Watches the news");

  const edited = lookRecords(made, { name: "Rover", hue: 30, template: null });
  assert.equal(edited.novogent?.setup, undefined, "an edit drops the mark");
  const after = toBot({ ...made, display_name: "Scout", ui_meta: edited });
  assert.equal(after.name, "Rover");
  assert.equal(
    toBot(profile({ display_name: "Scout", ui_meta: { "hermes-bots": { title: "Mira" } } })).name,
    "Mira",
  );
});

test("Hermes's effort words read as Novogent's thinking levels", () => {
  assert.equal(thinkingOf("medium"), "auto");
  assert.equal(thinkingOf("none"), "quick");
  assert.equal(thinkingOf("low"), "quick");
  assert.equal(thinkingOf("high"), "deep");
  assert.equal(thinkingOf("xhigh"), "max");
  assert.equal(thinkingOf("persistent"), "max");
  assert.equal(thinkingOf("something-new"), "auto");
});
