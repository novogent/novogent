import assert from "node:assert/strict";
import { test } from "node:test";

import { ANSWER_RULES_MAX, BOT_SOUL_MAX, type BotDetails } from "@novogent/api/schemas/bots";
import { AS_INSTRUCTED } from "@novogent/api/schemas/instructions";
import { plainLook } from "@novogent/avatar";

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
  newBotInput,
} from "./draft.ts";
import { editStarter, halfWritten, withStarter } from "./starters.ts";

const OPENING = "# Mira\n\nYou are Mira. You help with: Plans and schedules.";
const OWN = "Never book before ten.";

const SALES: Parameters<typeof botDraftFromTemplate>[0] = {
  id: "sales",
  names: ["Max", "Ruby"],
  purpose: "Leads and follow-ups",
  hue: 65,
  look: { ...plainLook("cat"), skin: "105" },
  answers: { tone: "warm" },
  instructions: "## How you work\n\n- Never promise a price the company has not confirmed.",
  starters: [{ label: "Write a follow-up", message: "Write a follow-up. The client:" }],
};

const details = (soul: string): BotDetails => ({
  bot: {
    id: "mira",
    profileName: "mira",
    name: "Mira",
    description: "Plans and schedules",
    hue: 165,
    template: null,
    section: null,
    model: null,
    isDefault: false,
    avatar: plainLook(),
    image: null,
  },
  soul,
  answerStyle: AS_INSTRUCTED,

  provider: null,
  skills: 0,
  busyInput: null,
  starters: [{ label: "My mail", message: "Read my mail. Send nothing.", needs: "mail" }],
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
  const striped = { ...original.avatar, skin: "2101" };
  assert.deepEqual(editedBotInput({ ...original, avatar: striped }, original).avatar, striped);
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

test("starters are saved whole and only when they changed; one part alone saves nothing", () => {
  const original = botDraftFromDetails(details(OPENING), 265);
  assert.equal("starters" in editedBotInput({ ...original, hue: 40 }, original), false);
  const label = { ...original, starters: editStarter(original.starters, 1, { label: "Plan" }) };
  assert.equal(botDraftChanged(label, original), false);
  assert.ok(label.starters[1] && halfWritten(label.starters[1]));
  const both = {
    ...label,
    starters: editStarter(label.starters, 1, { message: "Plan my week. What matters:" }),
  };
  assert.equal(botDraftChanged(both, original), true);
  assert.deepEqual(editedBotInput(both, original).starters, [
    { label: "My mail", message: "Read my mail. Send nothing.", needs: "mail" },
    { label: "Plan", message: "Plan my week. What matters:" },
  ]);
  const emptied = editStarter(editStarter(original.starters, 0, { label: "" }), 0, { message: "" });
  assert.deepEqual(editedBotInput({ ...original, starters: emptied }, original).starters, []);
  assert.equal(emptied[0]?.needs, undefined, "a new one in its place needs nothing");
});

test("a pressed starter keeps the words already written and replaces another starter", () => {
  const starters = [{ message: "Plan my week. What matters:" }, { message: "Compare these:" }];
  const press = (draft: string) => withStarter(draft, "Compare these:", starters);
  assert.equal(press(""), "Compare these:");
  assert.equal(press("two phones"), "Compare these:\ntwo phones");
  assert.equal(press("Plan my week. What matters:"), "Compare these:");
  assert.equal(press("Plan my week. What matters: two phones"), "Compare these:\ntwo phones");
});

test("a new Bot takes a template's starters along only when the person changed them", () => {
  const draft = botDraftFromTemplate(SALES, []);
  assert.equal("starters" in newBotInput(draft), false);
  const starters = editStarter(draft.starters, 0, { label: "Follow up" });
  assert.equal(newBotInput({ ...draft, starters }).starters?.[0]?.label, "Follow up");
});

test("a template fills the editor, its habits in the instructions and its way of answering beside them", () => {
  const draft = botDraftFromTemplate(SALES, ["Max"]);
  assert.equal(draft.name, "Ruby");
  assert.equal(draft.hue, SALES.hue);
  assert.ok(draft.soul.includes(SALES.instructions), "the person reads them before it is made");
  const input = newBotInput(draft);
  assert.equal(input.template, "sales");
  assert.equal(input.avatar?.skin, "105", "the Bot wears the template's look");
  assert.ok(
    input.soul.startsWith("# Ruby\n\nYou are Ruby. You help with: Leads and follow-ups.\n\n"),
  );
  assert.deepEqual(input.answerStyle, { tone: "warm", length: null, rules: "" });
});

test("an edit counts as a change only when something the person sees or the Bot is told differs", () => {
  const original = botDraftFromTemplate(SALES, []);
  assert.equal(botDraftChanged({ ...original }, original), false);
  assert.equal(botDraftChanged(editBotDraft(original, { name: "Max " }), original), false);
  assert.equal(botDraftChanged({ ...original, soul: `${original.soul}\n\n` }, original), false);
  assert.equal(botDraftChanged(editBotDraft(original, { name: "Mira" }), original), true);
  assert.equal(botDraftChanged({ ...original, soul: `${original.soul}\nMore.` }, original), true);
  const answerStyle = { ...original.answerStyle, tone: "direct" as const };
  assert.equal(botDraftChanged({ ...original, answerStyle }, original), true);
  const worn = original.avatar;
  assert.ok(worn);
  const bare = { ...worn, neck: null };
  assert.equal(botDraftChanged({ ...original, avatar: bare }, original), true, "its tie came off");
});
