import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { layoutOf } from "../layout.ts";
import { activeVersion, pruneVersions } from "./app.ts";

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
