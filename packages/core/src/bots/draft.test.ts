import assert from "node:assert/strict";
import { test } from "node:test";

import { ANSWER_RULES_MAX, BOT_SOUL_MAX, type BotDetails } from "@novogent/api/schemas/bots";

import {
  answerRulesTooLong,
  blankBotDraft,
  botDraftChanged,
  botDraftFromDetails,
  botDraftFromTemplate,
  botDraftReady,
  editBotDraft,
  editedBotInput,
  instructionsIssue,
  mainBotDraft,
  newBotInput,
} from "./draft.ts";
import { AS_INSTRUCTED } from "./instructions.ts";
import { BOT_TEMPLATE_IDS, knownTemplateId } from "./template-ids.ts";
import { BOT_TEMPLATES, offeredTemplateById } from "./templates.ts";

const OPENING = "# Mira\n\nYou are Mira. You help with: Plans and schedules.";
const OWN = "Never book before ten.";

const details = (soul: string): BotDetails => ({
  bot: {
    id: "mira",
    name: "Mira",
    description: "Plans and schedules",
    hue: 165,
    template: null,
    section: null,
    model: null,
    isDefault: false,
    avatar: { body: "round", eyes: "pill", head: null, face: null, neck: null, color: null },
    image: null,
  },
  soul,
  answerStyle: AS_INSTRUCTED,
  profile: "mira",
  provider: null,
  skills: 0,
  busyInput: null,
});

test("choosing how a Bot answers never touches its instructions", () => {
  const original = botDraftFromDetails(details(`${OPENING}\n\n${OWN}\n`), 265);
  const draft = editBotDraft(original, {
    answerStyle: { tone: "direct", length: "short", rules: " No tables. " },
  });
  assert.equal(draft.soul, original.soul);
  const input = editedBotInput(draft, original);
  assert.equal(input.soul, undefined);
  assert.deepEqual(input.answerStyle, { tone: "direct", length: "short", rules: "No tables." });
});

test("a new name or purpose rewrites only the opening Novogent wrote", () => {
  const original = botDraftFromDetails(details(`${OPENING}\n\n${OWN}\n`), 265);
  const renamed = editBotDraft(original, { name: "Nora" });
  assert.equal(
    renamed.soul,
    `# Nora\n\nYou are Nora. You help with: Plans and schedules.\n\n${OWN}\n`,
  );
  const retitled = editBotDraft(renamed, { role: "" });
  assert.equal(retitled.soul, `# Nora\n\nYou are Nora.\n\n${OWN}\n`);
  assert.equal(editedBotInput(retitled, original).soul, retitled.soul);
});

test("an opening the person wrote or rewrote is theirs, whatever the name becomes", () => {
  for (const soul of ["You are Hermes Agent. Be direct.", `${OPENING} And ${OWN}`]) {
    const original = botDraftFromDetails(details(soul), 265);
    const renamed = editBotDraft(original, { name: "Nora" });
    assert.equal(renamed.soul, soul);
    assert.equal(editedBotInput(renamed, original).soul, undefined);
  }
  const original = botDraftFromDetails(details(`${OPENING}\n\n${OWN}\n`), 265);
  const rewritten = editBotDraft(original, { soul: `You plan the week.\n\n${OWN}` });
  assert.equal(editBotDraft(rewritten, { name: "Nora" }).soul, `You plan the week.\n\n${OWN}`);
});

test("words typed before a new Bot has a name follow its opening, and survive an emptied name", () => {
  const typed = editBotDraft(blankBotDraft(40), { soul: OWN });
  const named = editBotDraft(typed, { name: "Mira" });
  assert.equal(named.soul, `# Mira\n\nYou are Mira.\n\n${OWN}`);
  const unnamed = editBotDraft(named, { name: "" });
  assert.equal(unnamed.soul, OWN);
  assert.equal(editBotDraft(unnamed, { name: "Kai" }).soul, `# Kai\n\nYou are Kai.\n\n${OWN}`);
});

test("empty or too long texts are not saved, and a Bot that has none already can still be renamed", () => {
  const original = botDraftFromDetails(details(`${OPENING}\n`), 265);
  assert.equal(botDraftReady(original, original), true);
  const emptied = editBotDraft(original, { soul: " \n" });
  assert.equal(instructionsIssue(emptied, original), "empty");
  assert.equal(botDraftReady(emptied, original), false);
  const long = editBotDraft(original, { soul: "x".repeat(BOT_SOUL_MAX) });
  assert.equal(instructionsIssue(long, original), "long");
  const rules = "x".repeat(ANSWER_RULES_MAX + 1);
  const ruled = editBotDraft(original, { answerStyle: { ...AS_INSTRUCTED, rules } });
  assert.equal(answerRulesTooLong(ruled), true);
  assert.equal(botDraftReady(ruled, original), false);
  const bare = botDraftFromDetails(details(""), 265);
  assert.equal(botDraftReady(editBotDraft(bare, { hue: 40 }), bare), true);
});

test("an edit sends the look only when it changed", () => {
  const original = botDraftFromDetails(details(OPENING), 265);
  assert.equal(editedBotInput({ ...original, hue: 40 }, original).avatar, undefined);
  assert.ok(original.avatar);
  const crowned = { ...original.avatar, head: "crown" as const };
  assert.deepEqual(editedBotInput({ ...original, avatar: crowned }, original).avatar, crowned);
});

test("an edit sends a picture chosen in it, or that it was taken off, and nothing otherwise", () => {
  const pictured = details(OPENING);
  pictured.bot.image = "/bot-images/mira?v=1700";
  const original = botDraftFromDetails(pictured, 265);
  const kept = editedBotInput({ ...original, hue: 40 }, original);
  assert.equal("image" in kept, false, "the picture it has is never sent back");
  const chosen = "data:image/webp;base64,UklGRgAAAABXRUJQ";
  assert.equal(editedBotInput({ ...original, image: chosen }, original).image, chosen);
  assert.equal(editedBotInput({ ...original, image: null }, original).image, null);
});

test("a template fills the editor, its habits in the instructions and its way of answering beside them", () => {
  const sales = BOT_TEMPLATES.find((t) => t.id === "sales");
  assert.ok(sales);
  const draft = botDraftFromTemplate(sales, "Leads and follow-ups", ["Max"]);
  assert.equal(draft.name, "Ruby");
  assert.equal(draft.hue, sales.hue);
  assert.ok(draft.soul.includes(sales.habits), "the person sees the habits before the Bot is made");
  const input = newBotInput(draft);
  assert.equal(input.template, "sales");
  assert.equal(input.avatar?.neck, sales.look.neck, "the Bot wears the template's look");
  assert.ok(
    input.soul.startsWith("# Ruby\n\nYou are Ruby. You help with: Leads and follow-ups.\n\n"),
  );
  assert.deepEqual(input.answerStyle, { tone: "warm", length: null, rules: "" });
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
});

test("an edit counts as a change only when something the person sees or the Bot is told differs", () => {
  const original = mainBotDraft("Takes the work nobody keeps");
  assert.equal(botDraftChanged({ ...original }, original), false);
  assert.equal(botDraftChanged(editBotDraft(original, { name: "Nova " }), original), false);
  assert.equal(botDraftChanged({ ...original, soul: `${original.soul}\n\n` }, original), false);
  assert.equal(botDraftChanged(editBotDraft(original, { name: "Mira" }), original), true);
  assert.equal(botDraftChanged({ ...original, soul: `${original.soul}\nMore.` }, original), true);
  const answerStyle = { ...original.answerStyle, tone: "direct" as const };
  assert.equal(botDraftChanged({ ...original, answerStyle }, original), true);
  const worn = original.avatar;
  assert.ok(worn, "the main Bot has a look");
  const bare = { ...worn, head: null };
  assert.equal(botDraftChanged({ ...original, avatar: bare }, original), true, "its hat came off");
});
