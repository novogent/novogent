import assert from "node:assert/strict";
import { test } from "node:test";

import {
  botIdFor,
  botNameFromFile,
  botNameIssue,
  freeNames,
  NAME_SUGGESTIONS,
  suggestName,
} from "./names.ts";
import { BOT_TEMPLATES } from "./templates.ts";

test("a display name becomes a Hermes profile name Hermes accepts", () => {
  assert.equal(botIdFor("Zoë's Helper", []), "zoes-helper");
  assert.equal(botIdFor("Işık Çağrı Şüheda", []), "isik-cagri-suheda");
  assert.equal(botIdFor("  Sales — EU  ", []), "sales-eu");
  assert.equal(botIdFor("日本", []), "bot", "a name without Latin letters still gets an id");
});

test("a taken or reserved id is never reused", () => {
  assert.equal(botIdFor("Mira", ["mira"]), "mira-2");
  assert.equal(botIdFor("Mira", ["mira", "mira-2"]), "mira-3");
  assert.equal(botIdFor("Default", []), "default-2");
  assert.equal(botIdFor("Hermes", []), "hermes-2");
  assert.equal(botIdFor("Chat", []), "chat-2", "a hermes subcommand would break the Bot's alias");
  assert.equal(botIdFor("New", []), "new-2", "/bots/new is the new Bot screen");
});

test("a long name keeps the id within the profile name limit", () => {
  const id = botIdFor("a".repeat(90), []);
  assert.ok(id.length <= 64);
  assert.match(id, /^[a-z0-9][a-z0-9_-]{0,63}$/);
});

test("suggestions leave out names a Bot here already has, ignoring case", () => {
  assert.ok(!freeNames(["atlas", " NOVA "]).includes("Atlas"));
  assert.ok(!freeNames(["atlas", " NOVA "]).includes("Nova"));
  assert.deepEqual(freeNames(NAME_SUGGESTIONS), NAME_SUGGESTIONS, "all taken: suggest them all");
  const researcher = BOT_TEMPLATES.find((t) => t.id === "researcher");
  assert.ok(researcher);
  assert.equal(suggestName(researcher, ["Atlas"]), researcher.names[1]);
});

test("a name is required and kept within its limit", () => {
  assert.equal(botNameIssue("   "), "empty");
  assert.equal(botNameIssue("x".repeat(41)), "long");
  assert.equal(botNameIssue("Mira"), null);
});

test("a Bot file suggests the name it was exported under", () => {
  assert.equal(botNameFromFile("atlas-20261128-101500.tar.gz"), "atlas");
  assert.equal(botNameFromFile("Sales Bot.tgz"), "Sales Bot");
  assert.equal(botIdFor(botNameFromFile("atlas.tar.gz"), ["atlas"]), "atlas-2");
});
