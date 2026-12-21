import assert from "node:assert/strict";
import { test } from "node:test";

import {
  profileNameFor,
  botNameFromFile,
  botNameIssue,
  freeNames,
  NAME_SUGGESTIONS,
  suggestName,
} from "./names.ts";

test("a display name becomes a Hermes profile name Hermes accepts", () => {
  assert.equal(profileNameFor("Zoë's Helper", []), "zoes-helper");
  assert.equal(profileNameFor("Işık Çağrı Şüheda", []), "isik-cagri-suheda");
  assert.equal(profileNameFor("  Sales — EU  ", []), "sales-eu");
  assert.equal(
    profileNameFor("日本", []),
    "bot",
    "a name without Latin letters still gets a profile",
  );
});

test("a taken or reserved profile name is never reused", () => {
  assert.equal(profileNameFor("Mira", ["mira"]), "mira-2");
  assert.equal(profileNameFor("Mira", ["mira", "mira-2"]), "mira-3");
  assert.equal(profileNameFor("Default", []), "default-2");
  assert.equal(profileNameFor("Hermes", []), "hermes-2");
  assert.equal(
    profileNameFor("Chat", []),
    "chat-2",
    "a hermes subcommand would break the Bot's alias",
  );
  assert.equal(profileNameFor("New", []), "new-2", "/bots/new is the new Bot screen");
});

test("a long name keeps the result within the profile name limit", () => {
  const id = profileNameFor("a".repeat(90), []);
  assert.ok(id.length <= 64);
  assert.match(id, /^[a-z0-9][a-z0-9_-]{0,63}$/);
});

test("suggestions leave out names a Bot here already has, ignoring case", () => {
  assert.ok(!freeNames(["atlas", " NOVA "]).includes("Atlas"));
  assert.ok(!freeNames(["atlas", " NOVA "]).includes("Nova"));
  assert.deepEqual(freeNames(NAME_SUGGESTIONS), NAME_SUGGESTIONS, "all taken: suggest them all");
  assert.equal(suggestName(["Atlas", "Iris"], ["atlas"]), "Iris");
  assert.equal(suggestName(["Atlas"], ["Atlas"]), "Atlas", "all taken: the first again");
});

test("a name is required and kept within its limit", () => {
  assert.equal(botNameIssue("   "), "empty");
  assert.equal(botNameIssue("x".repeat(41)), "long");
  assert.equal(botNameIssue("Mira"), null);
});

test("a Bot file suggests the name it was exported under", () => {
  assert.equal(botNameFromFile("atlas-20261128-101500.tar.gz"), "atlas");
  assert.equal(botNameFromFile("Sales Bot.tgz"), "Sales Bot");
  assert.equal(profileNameFor(botNameFromFile("atlas.tar.gz"), ["atlas"]), "atlas-2");
});
