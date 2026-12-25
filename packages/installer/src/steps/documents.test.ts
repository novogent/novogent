import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { findOffice, officeDownload } from "./documents.ts";

test("a workspace uses the installation's own LibreOffice before any other on the computer", (t) => {
  const service = mkdtempSync(join(tmpdir(), "novogent-office-"));
  t.after(() => rmSync(service, { recursive: true, force: true }));
  writeFileSync(join(service, "workspaces.json"), "{}");
  const program = join(service, "office", "program", "soffice");
  mkdirSync(join(service, "office", "program"), { recursive: true });
  writeFileSync(program, "", { mode: 0o755 });

  assert.equal(findOffice(service), program);
});

test("a folder without an installation, as in a container, offers no download", (t) => {
  const home = mkdtempSync(join(tmpdir(), "novogent-office-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));

  assert.equal(officeDownload(home), null);
});
