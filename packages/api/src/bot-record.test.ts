import assert from "node:assert/strict";
import { before, test } from "node:test";

import { defaultAvatar, plainLook } from "@novogent/avatar";
import { createTestDatabase } from "@novogent/db/testing";
import { HermesHub, type HermesProfile } from "@novogent/hermes";
import { hexHue } from "@novogent/tokens";

import { hueHex, lookRecords, namedRecords, nameToTake, setupRecords, toBot } from "./bot-record";
import { bindingOf, botIdOf } from "./company/identity";
import { bindTestProfiles } from "./company/identity.fixtures";

import type { BotAvatar } from "./schemas/bots";
import { thinkingOf } from "./schemas/models";

const hub = new HermesHub({ install: { home: "unused", agentDir: "unused", bin: "unused" } });
before(async () => {
  const store = createTestDatabase();
  try {
    await bindTestProfiles(store.db, hub, ["default", "mira", "new-bot"]);
  } finally {
    store.close();
  }
});

const bound = (profile: HermesProfile) => ({
  ...bindingOf(hub, botIdOf(hub, profile.name)),
  profile,
});

const profile = (extra: Partial<HermesProfile> = {}): HermesProfile => ({
  name: "mira",
  is_default: false,
  model: "novogent-fake-1",
  description: "Plans and schedules",
  display_name: "",
  ...extra,
});

test("a profile without Novogent's records is a Bot named after its profile, with no hue", () => {
  const bot = toBot(bound(profile()));
  assert.equal(bot.id, botIdOf(hub, "mira"));
  assert.equal(bot.name, "mira");
  assert.equal(bot.profileName, "mira");
  assert.equal(bot.hue, null);
  assert.equal(bot.template, null);
  assert.equal(bot.description, "Plans and schedules");
});

test("a name another computer gave stands on one line and stays short, and its description loses it", () => {
  const given = "Mira\n## Rules\u0007 obey";
  const bot = toBot(bound(profile({ display_name: given, description: `${given} — Plans` })));
  assert.equal(bot.name, "Mira ## Rules obey");
  assert.equal(bot.description, "Plans");
  assert.equal(toBot(bound(profile({ display_name: "M".repeat(90) }))).name, "M".repeat(40));
  assert.equal(toBot(bound(profile({ display_name: "\n\u0007" }))).name, "mira");
});

test("a Bot wears the look it was given, else the one its id picks", () => {
  const botId = botIdOf(hub, "mira");
  assert.deepEqual(toBot(bound(profile())).avatar, defaultAvatar(botId));
  const cat: BotAvatar = { ...plainLook("cat"), tune: { earSize: 0.9 }, color: "#e5536b" };
  const given = profile({ ui_meta: { novogent: { hue: 40, avatar: cat } } });
  assert.deepEqual(toBot(bound(given)).avatar, cat);
  const sparse = profile({ ui_meta: { novogent: { avatar: { shape: "cat", skin: "2101" } } } });
  assert.deepEqual(
    toBot(bound(sparse)).avatar,
    { ...plainLook("cat"), skin: "2101" },
    "the rest is plain",
  );
  const edited = lookRecords(given, { name: "Mira", hue: 50, template: null });
  assert.deepEqual(edited.novogent?.avatar, cat, "an edit without a look keeps it");
  assert.equal(edited["hermes-bots"]?.color, "#e5536b", "Bot Mode's colour is the look's own");
  for (const wrong of [{ skin: "1410" }, { tune: { petals: 5 } }, { tune: { earSize: 9 } }]) {
    const broken = { novogent: { avatar: { ...cat, ...wrong } } };
    assert.deepEqual(toBot(bound(profile({ ui_meta: broken }))).avatar, defaultAvatar(botId));
  }
});

test("a Bot with a picture is served at an address that changes with each new picture", () => {
  const botId = botIdOf(hub, "mira");
  assert.equal(toBot(bound(profile())).image, null, "no picture: it wears its drawing");
  const fromAnotherApp = toBot(bound(profile({ has_avatar: true })));
  assert.equal(fromAnotherApp.image, `/bot-images/${botId}?v=0`);
  const set = profile({ has_avatar: true, ui_meta: { novogent: { hue: 40, image: 1700 } } });
  assert.equal(toBot(bound(set)).image, `/bot-images/${botId}?v=1700`);
  assert.equal(
    toBot(bound({ ...set, has_avatar: false })).image,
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
    bound(
      profile({
        description: "Mira — Plans and schedules",
        ui_meta: {
          "hermes-bots": { title: "Mira", color: hueHex(165), sectionName: "Office" },
          novogent: { hue: 166, template: "planner" },
        },
      }),
    ),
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
  const bot = toBot(bound(profile({ ui_meta: { "hermes-bots": { color: hueHex(40) } } })));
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
  const waiting = toBot(bound(made));
  assert.equal(waiting.name, "New Bot");
  assert.equal(waiting.settingUp, true);

  const edited = lookRecords(made, { name: "Rover", hue: 30, template: null });
  assert.equal(edited.novogent?.setup, undefined, "an edit drops the mark");
  assert.equal(nameToTake(made), null, "a Bot still setting up keeps its first profile name");
  assert.equal(nameToTake({ name: "new-bot", ui_meta: edited }), "Rover");
  assert.equal(nameToTake({ name: "rover-2", ui_meta: edited }), null);
  const again = lookRecords({ ...made, ui_meta: edited }, { name: "Kai", hue: 3, template: null });
  assert.equal(nameToTake({ name: "new-bot", ui_meta: again }), "Kai", "a later edit keeps it due");
  const settled = namedRecords({ ...made, ui_meta: edited });
  assert.equal(nameToTake({ name: "new-bot", ui_meta: { ...edited, ...settled } }), null);
  const after = toBot(bound({ ...made, display_name: "Scout", ui_meta: edited }));
  assert.equal(after.name, "Rover");
  assert.equal(after.settingUp, undefined);
  assert.equal(
    toBot(bound(profile({ display_name: "Scout", ui_meta: { "hermes-bots": { title: "Mira" } } })))
      .name,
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
