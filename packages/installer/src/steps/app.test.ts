import assert from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { layoutOf } from "../layout.ts";
import { activeVersion, installVersion, pruneVersions } from "./app.ts";

// A stand-in `npm`: `pack` makes the tarball npm would, `ci` notes its arguments and the pinned
// list it would follow, and fails while the package says so.
const NPM = `#!/bin/sh
case "$1" in
  pack) tar -czf "$4/novogent-1.0.0.tgz" -C "$2/.." package ;;
  ci)
    cat "$3/npm-shrinkwrap.json" > "$3/followed"
    echo "$*" > "$3/arguments"
    if [ -f "$3/broken" ]; then echo "integrity checksum failed" >&2; exit 1; fi ;;
  *) exit 2 ;;
esac
`;

test(
  "a version installs the packages its shrinkwrap pins, runs none of their scripts, and is whole or absent",
  { skip: process.platform === "win32" },
  async (t) => {
    const scratch = mkdtempSync(join(tmpdir(), "novogent-install-"));
    t.after(() => rmSync(scratch, { recursive: true, force: true }));
    const source = join(scratch, "package");
    mkdirSync(source);
    writeFileSync(join(source, "package.json"), '{"name": "novogent", "version": "1.0.0"}');
    writeFileSync(join(source, "npm-shrinkwrap.json"), "pinned");
    writeFileSync(join(scratch, "npm"), NPM);
    chmodSync(join(scratch, "npm"), 0o755);
    const layout = layoutOf(join(scratch, "home"));

    writeFileSync(join(source, "broken"), "");
    await assert.rejects(installVersion(layout, source, { folder: scratch }), /integrity/);
    assert.deepEqual(readdirSync(layout.versions), []);

    rmSync(join(source, "broken"));
    const root = await installVersion(layout, source, { folder: scratch });
    assert.equal(root, join(layout.versions, "1.0.0", "node_modules", "novogent"));
    assert.equal(readFileSync(join(root, "followed"), "utf8"), "pinned");
    assert.match(readFileSync(join(root, "arguments"), "utf8"), /^ci .*--ignore-scripts/);
    assert.deepEqual(readdirSync(layout.versions), ["1.0.0"]);
  },
);

test("pruning keeps the running version, even through a symlinked home and a longer name", (t) => {
  const scratch = mkdtempSync(join(tmpdir(), "novogent-versions-"));
  t.after(() => rmSync(scratch, { recursive: true, force: true }));
  mkdirSync(join(scratch, "real"));
  symlinkSync(join(scratch, "real"), join(scratch, "home"));
  const layout = layoutOf(join(scratch, "home"));
  const names = ["0.0.1", "0.0.10", "0.0.2"];
  names.forEach((name, age) => {
    mkdirSync(join(layout.versions, name, "node_modules", "novogent"), { recursive: true });
    const when = new Date(Date.now() - age * 60_000);
    utimesSync(join(layout.versions, name), when, when);
  });
  assert.equal(activeVersion(layout), null);
  symlinkSync(join(layout.versions, "0.0.1", "node_modules", "novogent"), layout.current);

  assert.equal(activeVersion(layout), "0.0.1");
  assert.deepEqual(pruneVersions(layout, 0).sort(), ["0.0.10", "0.0.2"]);
  assert.ok(existsSync(join(layout.versions, "0.0.1")));
});
