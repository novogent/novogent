import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

import { hermesHomeIn, hermesHomeRoot, installHome, programIn } from "./hermes.ts";

test("a Hermes installed under a home's hermes-agent runs under that home", (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "novogent-hermes-home-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, "company");
  const bin = join(home, "hermes-agent", ".hermes", "bin", "hermes");
  mkdirSync(join(bin, ".."), { recursive: true });
  writeFileSync(bin, "");
  assert.equal(installHome(bin), null, "a folder without Hermes's settings is no home");
  writeFileSync(join(home, "config.yaml"), "");
  assert.equal(installHome(bin), home);
  const elsewhere = join(root, "bin", "hermes");
  mkdirSync(join(elsewhere, ".."), { recursive: true });
  writeFileSync(elsewhere, "");
  assert.equal(installHome(elsewhere), null);
});

test("a picked folder leads to the Hermes home it belongs to, and an empty one to none", (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "novogent-hermes-folder-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  assert.equal(hermesHomeIn(root), null);
  writeFileSync(join(root, "config.yaml"), "");
  assert.equal(hermesHomeIn(root), null, "another program's config.yaml is no Hermes");
  const home = join(root, ".hermes");
  mkdirSync(join(home, "profiles", "ada"), { recursive: true });
  mkdirSync(join(home, "hermes-agent"));
  writeFileSync(join(home, "config.yaml"), "");
  for (const folder of [root, home, join(home, "profiles", "ada"), join(home, "hermes-agent")])
    assert.equal(hermesHomeIn(folder), home);
  assert.equal(programIn(home), null);
});

test("a named profile's HERMES_HOME names the root that holds every agent", () => {
  const root = resolve("/srv/hermes");
  assert.equal(hermesHomeRoot({ HERMES_HOME: join(root, "profiles", "ada") }), root);
  assert.equal(hermesHomeRoot({ HERMES_HOME: root }), root);
});

test("an unset HERMES_HOME names no root", () => {
  assert.equal(hermesHomeRoot({}), null);
  assert.equal(hermesHomeRoot({ HERMES_HOME: "" }), null);
});
