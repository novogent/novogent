import assert from "node:assert/strict";
import { test } from "node:test";

import { testAccess } from "../access/access.fixtures";
import { PreviewLines, previewFiles } from "./previews";
import { refuseTypedFiles } from "./refs";

test("a preview line is found in a finished reply and as soon as its line is whole in a live one", () => {
  const text = `Look:\n::preview{file="a/plan.html" height=300}\nand ::preview{file="no.html"}\n::preview{file='b.html'}`;
  assert.deepEqual(previewFiles(text), ["a/plan.html", "b.html"]);
  const live = new PreviewLines();
  assert.deepEqual(live.read('Look:\n::preview{file="a/pl'), []);
  assert.deepEqual(live.read('an.html"}'), ["a/plan.html"]);
  assert.deepEqual(live.read('\n::preview{file="a/plan.html"}'), []);
});

test("only an owner names files of the working folder in the words of a message", () => {
  for (const text of ["read @file:plan.txt", "@folder:notes", "what is @diff", "(@git:3)"]) {
    assert.throws(() => refuseTypedFiles(testAccess(["ada"]), text), { code: "FORBIDDEN" });
    refuseTypedFiles(testAccess(["ada"], true), text);
  }
  refuseTypedFiles(testAccess(["ada"]), "write to me@file:x or @different, 5 @ 3");
});
