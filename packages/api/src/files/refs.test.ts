import assert from "node:assert/strict";
import { test } from "node:test";

import { testAccess } from "../access/access.fixtures";
import { enrollmentFixture } from "../company/enrollment.fixtures";
import { chatPlace, FileSeal, refuseTypedFiles, stagedPath } from "./refs";
import { uploadName } from "./upload-names";

test("an address a conversation named does not go into a message as a staged file", async (t) => {
  const { db, roster } = await enrollmentFixture(t);
  const [bot] = await roster();
  assert.ok(bot);
  const seal = await FileSeal.of({ db }, bot.id, chatPlace(null));
  const chat = { botId: bot.id };
  const named = seal.path("@file:/etc/hosts", Date.now());
  assert.throws(() => stagedPath({ db }, chat, named), /Attach the file again/);
  const staged = seal.upload({ kind: "file", name: "a.txt", ref: "@file:a.txt" });
  assert.ok(staged.kind === "file");
  assert.equal(stagedPath({ db }, chat, staged.ref), "@file:a.txt");
});

test("only an owner names files of the folder in a message, in whatever spelling Hermes reads", () => {
  const member = testAccess();
  for (const text of ["@file:keys.txt", "@\u001b[200~file:keys.txt", "caf\u00e9@diff"])
    assert.throws(() => refuseTypedFiles(member, text), { code: "FORBIDDEN" }, text);
  refuseTypedFiles(member, "write to me@file:x or @different, 5 @ 3");
  refuseTypedFiles(testAccess([], true), "@file:keys.txt");
});

test("a sent file Hermes would take for instructions is kept under another name; any other keeps its own", () => {
  for (const name of [
    "AGENTS.md",
    "agents.MD",
    "Claude.md",
    ".cursorrules",
    ".hermes.md",
    "AGENT\u017f.md",
  ])
    assert.equal(uploadName(name), `${name}.txt`);
  for (const name of ["agents.pdf", "my AGENTS.md", "README.md", "claude.md.txt"])
    assert.equal(uploadName(name), name);
});
