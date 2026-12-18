import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { baselinePath, checkAdvisories } from "../src/check-advisories.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

const advisory = (id, name, severity) => ({
  github_advisory_id: id,
  module_name: name,
  severity,
  title: `${name} flaw`,
  patched_versions: ">=2.0.0",
  url: `https://github.com/advisories/${id}`,
  findings: [{ paths: [`packages__x>${name}`] }],
});

const report = {
  advisories: {
    1: advisory("GHSA-aaaa", "left", "critical"),
    2: advisory("GHSA-bbbb", "right", "high"),
    3: advisory("GHSA-cccc", "minor", "moderate"),
  },
};

function fixture(t, baseline) {
  const root = mkdtempSync(join(tmpdir(), "novogent-advisories-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, dirname(baselinePath)), { recursive: true });
  if (baseline) writeFileSync(join(root, baselinePath), JSON.stringify(baseline));
  return root;
}

test("passes when every high or critical advisory is in the baseline and ignores moderate ones", (t) => {
  const root = fixture(t, ["GHSA-aaaa left", "GHSA-bbbb right"]);
  const result = checkAdvisories(report, root);
  assert.equal(result.ok, true, result.errors.join("\n"));
  assert.equal(result.count, 2);
});

test("fails on a new advisory and names its fix", (t) => {
  const root = fixture(t, ["GHSA-aaaa left"]);
  const result = checkAdvisories(report, root);
  assert.equal(result.ok, false);
  assert.match(
    result.errors[0],
    /^new high advisory GHSA-bbbb right: right flaw; patched >=2\.0\.0/,
  );
});

test("fails on a baseline entry that is no longer reported, so the baseline only shrinks", (t) => {
  const root = fixture(t, ["GHSA-aaaa left", "GHSA-bbbb right", "GHSA-gone old"]);
  const result = checkAdvisories(report, root);
  assert.deepEqual(result.errors, [
    `GHSA-gone old no longer reported; remove it from ${baselinePath} so the baseline only shrinks`,
  ]);
});

test("the command prints the current keys from a saved report", (t) => {
  const root = fixture(t);
  const input = join(root, "report.json");
  writeFileSync(input, JSON.stringify(report));
  const run = spawnSync(
    process.execPath,
    [
      join(repository, "tooling/scripts/src/check-advisories.mjs"),
      "--input",
      input,
      "--print-baseline",
    ],
    { encoding: "utf8" },
  );
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout), ["GHSA-aaaa left", "GHSA-bbbb right"]);
});
