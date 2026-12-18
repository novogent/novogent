import assert from "node:assert/strict";
import { test } from "node:test";

import type { BotDetails } from "@novogent/api/schemas/bots";

import {
  newBotInput,
  botDraftFromDetails,
  botDraftChanged,
  botDraftFromTemplate,
  editedBotInput,
  mainBotDraft,
} from "./draft.ts";
import { composeSoul, isComposedSoul, LANGUAGE_RULE, readSoul } from "./personality.ts";
import { BOT_TEMPLATE_IDS, knownTemplateId } from "./template-ids.ts";
import { BOT_TEMPLATES, offeredTemplateById } from "./templates.ts";

const SOUL_PARTS = { name: "Mira", role: "Plans", personality: "concise" as const, custom: "" };

const details = (soul: string, template: string | null = null): BotDetails => ({
  bot: {
    id: "mira",
    name: "Mira",
    description: "Plans and schedules",
    hue: 165,
    template,
    section: null,
    model: null,
    isDefault: false,
    avatar: { body: "round", eyes: "pill", head: null, face: null, neck: null, color: null },
    image: null,
  },
  soul,
  profile: "mira",
  provider: null,
  skills: 0,
  busyInput: null,
});

test("a preset personality reads back as that preset, with or without a template's habits", () => {
  const soul = composeSoul({ name: "Mira", role: "Plans", personality: "concise", custom: "" });
  assert.ok(soul.includes(LANGUAGE_RULE), "the Bot answers in the person's language");
  assert.deepEqual(readSoul(soul), { personality: "concise", custom: "" });

  const planner = BOT_TEMPLATES.find((t) => t.id === "planner");
  assert.ok(planner);
  const withHabits = composeSoul({
    name: "Mira",
    role: "Plans",
    personality: "direct",
    custom: "",
    habits: planner.habits,
  });
  assert.deepEqual(readSoul(withHabits, planner.habits), { personality: "direct", custom: "" });
});

test("a person's own words read back as custom, without the template's habits repeated", () => {
  const coder = BOT_TEMPLATES.find((t) => t.id === "coder");
  assert.ok(coder);
  const soul = composeSoul({
    name: "Kai",
    role: "Code",
    personality: "custom",
    custom: "Calm. Uses short sentences.",
    habits: coder.habits,
  });
  assert.deepEqual(readSoul(soul, coder.habits), {
    personality: "custom",
    custom: "Calm. Uses short sentences.",
  });
  const again = composeSoul({
    name: "Kai",
    role: "Code",
    personality: "custom",
    custom: readSoul(soul, coder.habits).custom,
    habits: coder.habits,
  });
  assert.equal(again, soul, "saving unchanged words writes the same SOUL");
});

test("a SOUL Novogent did not write is kept when only the name or colour changes", () => {
  const foreign = "You are Hermes Agent. Be direct.";
  assert.equal(isComposedSoul(foreign), false);
  const original = botDraftFromDetails(details(foreign), 265);
  assert.equal(original.personality, "custom");
  const renamed = editedBotInput(
    { ...original, name: "Mira Two", hue: 40 },
    { draft: original, soul: foreign },
  );
  assert.equal(renamed.soul, undefined);
  const changed = editedBotInput(
    { ...original, personality: "warm" },
    { draft: original, soul: foreign },
  );
  assert.ok(changed.soul?.startsWith("# Mira\n\nYou are Mira."));
});

test("an edit sends the look only when it changed", () => {
  const original = botDraftFromDetails(details(composeSoul(SOUL_PARTS)), 265);
  const same = editedBotInput({ ...original, name: "Mira Two" }, { draft: original, soul: "" });
  assert.equal(same.avatar, undefined);
  assert.ok(original.avatar);
  const crowned = { ...original.avatar, head: "crown" as const };
  const changed = editedBotInput({ ...original, avatar: crowned }, { draft: original, soul: "" });
  assert.deepEqual(changed.avatar, crowned);
});

test("an edit sends a picture chosen in it, or that it was taken off, and nothing otherwise", () => {
  const pictured = details(composeSoul(SOUL_PARTS));
  pictured.bot.image = "/bot-images/mira?v=1700";
  const original = botDraftFromDetails(pictured, 265);
  const kept = editedBotInput({ ...original, name: "Mira Two" }, { draft: original, soul: "" });
  assert.equal("image" in kept, false, "the picture it has is never sent back");
  const chosen = "data:image/webp;base64,UklGRgAAAABXRUJQ";
  const replaced = editedBotInput({ ...original, image: chosen }, { draft: original, soul: "" });
  assert.equal(replaced.image, chosen);
  const removed = editedBotInput({ ...original, image: null }, { draft: original, soul: "" });
  assert.equal(removed.image, null);
});

test("a template fills the editor and its habits reach the SOUL it creates", () => {
  const sales = BOT_TEMPLATES.find((t) => t.id === "sales");
  assert.ok(sales);
  const draft = botDraftFromTemplate(sales, "Leads and follow-ups", ["Max"]);
  assert.equal(draft.name, "Ruby");
  assert.equal(draft.hue, sales.hue);
  const input = newBotInput(draft);
  assert.equal(input.template, "sales");
  assert.equal(input.avatar?.neck, sales.look.neck, "the Bot wears the template's look");
  assert.ok(input.soul.includes(sales.habits));
  assert.ok(input.soul.includes("You help with: Leads and follow-ups."));
  assert.deepEqual(
    botDraftFromDetails(details(input.soul, "sales"), 265).personality,
    sales.personality,
  );
});

test("every template has its own palette hue and at least one name", () => {
  assert.deepEqual(
    BOT_TEMPLATES.map((t) => t.id),
    [...BOT_TEMPLATE_IDS],
    "the frame's template ids are the templates', in order",
  );
  assert.equal(knownTemplateId("chef"), "chef");
  assert.equal(knownTemplateId("pirate"), undefined);
  const hues = new Set(BOT_TEMPLATES.map((t) => t.hue));
  assert.equal(hues.size, BOT_TEMPLATES.length);
  for (const template of BOT_TEMPLATES) assert.ok(template.names.length > 0);
});

test("a new company's main Bot takes its own template, which the new Bot screen never offers", () => {
  const draft = mainBotDraft("Takes the work nobody keeps");
  assert.equal(draft.template, "main");
  assert.equal(draft.name, "Nova");
  assert.equal(knownTemplateId("main"), "main", "its row names its template");
  assert.equal(offeredTemplateById("main"), undefined);
  assert.equal(offeredTemplateById("chef")?.id, "chef");
  const { soul } = newBotInput(draft);
  assert.equal(botDraftFromDetails(details(soul, "main"), 0).personality, "warm");
});

test("an edit counts as a change only when something the person sees or the Bot is told differs", () => {
  const original = mainBotDraft("Takes the work nobody keeps");
  assert.equal(botDraftChanged({ ...original }, original), false);
  assert.equal(botDraftChanged({ ...original, name: ` ${original.name} ` }, original), false);
  assert.equal(botDraftChanged({ ...original, name: "Mira" }, original), true);
  assert.equal(botDraftChanged({ ...original, personality: "direct" }, original), true);
  const worn = original.avatar;
  assert.ok(worn, "the main Bot has a look");
  const bare = { ...worn, head: null };
  assert.equal(botDraftChanged({ ...original, avatar: bare }, original), true, "its hat came off");
});
