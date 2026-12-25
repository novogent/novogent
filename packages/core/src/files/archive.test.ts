import assert from "node:assert/strict";
import { test } from "node:test";

import { archiveName, unpacks } from "./archive.ts";

test("a zip takes the name of its folder, or of the one its entries share", () => {
  assert.equal(archiveName(["bots/ada/Faturalar"], "Files"), "Faturalar.zip");
  assert.equal(archiveName(["docs/a.txt", "docs/old"], "Files"), "docs.zip");
  assert.equal(archiveName(["docs/a.txt", "docs/old/b.txt"], "Files"), "docs.zip");
});

test("entries that share only the working folder take the given name", () => {
  assert.equal(archiveName(["docs/a.txt", "plans/b.txt"], "Files"), "Files.zip");
  assert.equal(archiveName(["doc", "docs/b.txt"], "Files"), "Files.zip");
});

test("only a zip file unpacks", () => {
  assert.ok(unpacks({ folder: false, name: "Muhasebe.ZIP" }));
  assert.ok(!unpacks({ folder: true, name: "old.zip" }));
  assert.ok(!unpacks({ folder: false, name: "old.rar" }));
});
