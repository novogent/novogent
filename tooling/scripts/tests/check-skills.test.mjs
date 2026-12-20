import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, symlinkSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { SKILL, skillFixture } from "./helpers/skill-fixture.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const command = JSON.parse(readFileSync(join(repository, "package.json"), "utf8")).scripts[
  "skills:check"
];
const [runtime, script] = command.split(" ");
const values = `${SKILL}/references/values.md`;
const delivery = `${SKILL}/references/delivery.md`;

function fixture(t) {
  const files = skillFixture(t);
  const run = (...args) =>
    spawnSync(runtime, [join(repository, script), "--root", files.root, ...args], {
      encoding: "utf8",
      timeout: 15000,
    });
  /** The errors of a run that must fail. */
  const errors = () => {
    const result = run("--json");
    assert.equal(result.status, 1, result.stdout);
    return JSON.parse(result.stdout).errors.join("\n");
  };
  return { ...files, run, errors };
}

test("the registered command validates the skill and emits blind evaluation input", (t) => {
  const { run, read } = fixture(t);
  const before = read(values);
  const result = run("--json");
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const data = JSON.parse(result.stdout);
  assert.deepEqual(data.errors, []);
  const { links, ...summary } = data.summary;
  assert.deepEqual(summary, { references: 2, topics: 2, decisions: 2, cases: 6 });
  assert.ok(links > 0);
  const input = run("--eval-input");
  assert.equal(input.status, 0, input.stderr);
  const evaluation = JSON.parse(input.stdout);
  assert.deepEqual(evaluation.references[0], { name: "values", work: "Reviewing values" });
  assert.equal(evaluation.cases.length, 6);
  assert.deepEqual(Object.keys(evaluation.cases[0]).sort(), ["id", "prompt"]);
  assert.equal(read(values), before);
});

test("refuses a second Novogent skill, and a vendor skill's broken link into this one", (t) => {
  const { put, errors } = fixture(t);
  put(".agents/skills/ng-data/SKILL.md", "---\nname: ng-data\ndescription: x\n---\n# Data\n");
  put(
    ".agents/skills/vendor/SKILL.md",
    "# Vendor\n\n[moved](../novogent/references/moved.md) and [its own](missing.md)\n",
  );
  const found = errors();
  assert.match(found, /skills\/ng-data: Novogent has one skill/);
  assert.match(found, /skills\/vendor\/SKILL\.md: Invalid link \.\.\/novogent\/references\/moved/);
  assert.doesNotMatch(found, /missing\.md/);
});

test("refuses a reference that no row or two rows link, and a mislabelled row", (t) => {
  const { change, put, read, errors } = fixture(t);
  put(`${SKILL}/references/orphan.md`, read(values));
  change(`${SKILL}/SKILL.md`, (text) => `${text}| Again | [value](references/values.md) |\n`);
  const found = errors();
  assert.match(found, /references\/orphan\.md: No routing row/);
  assert.match(found, /Reference routed twice: values/);
  assert.match(found, /Routing label value must be the reference name values/);
});

test("refuses an unlinked, nested or oversized topic and a folder without its reference", (t) => {
  const { change, put, errors } = fixture(t);
  put(`${SKILL}/references/values/draft.md`, "# Draft\n");
  put(`${SKILL}/references/values/deep/nested.md`, "# Nested\n");
  put(`${SKILL}/references/lost/topic.md`, "# Topic\n");
  change(`${SKILL}/references/delivery/example.md`, (text) => text + "x".repeat(48 * 1024));
  const found = errors();
  assert.match(found, /values\/draft\.md: A topic must be linked directly/);
  assert.match(found, /nested\.md: A topic is one Markdown file directly under/);
  assert.match(found, /references\/lost: A topic folder needs references\/lost\.md/);
  assert.match(found, /delivery\/example\.md: \d+ bytes exceed 49152/);
});

test("refuses a reference with missing, reordered or empty sections, or too long to read", (t) => {
  const { change, errors } = fixture(t);
  change(values, (text) => text.replace("## Failure handling", "## Failures"));
  change(delivery, (text) =>
    text
      .replace("Observe the caller result.", "")
      .replace("1. Inspect the owner.", "word ".repeat(1001)),
  );
  const found = errors();
  assert.match(found, /values\.md: Expected ordered sections: Scope, Procedure/);
  assert.match(found, /delivery\.md: Empty section: Completion/);
  assert.match(found, /delivery\.md: Exceeds 100 lines or 1000 words/);
});

test("rejects a broken local link instead of emitting evaluation inputs", (t) => {
  const { change, run } = fixture(t);
  change(values, (text) => text.replace("values/example.md", "values/missing.md"));
  const result = run("--eval-input");
  assert.equal(result.status, 1);
  const data = JSON.parse(result.stdout);
  assert.ok(data.errors.some((error) => error.includes("values/missing.md")));
  assert.equal("cases" in data, false);
});

test("rejects duplicate YAML keys and aliases rather than selecting a convenient value", (t) => {
  const { change, errors } = fixture(t);
  const path = `${SKILL}/SKILL.md`;
  change(path, (text) => text.replace("name: novogent", "name: novogent\nname: other"));
  assert.match(errors(), /DUPLICATE_KEY/);
  change(path, (text) =>
    text
      .replace("name: novogent\nname: other", "name: &name novogent")
      .replace(/description: .*/, "description: *name"),
  );
  assert.match(errors(), /alias/i);
});

test("rejects a record that two references or none own, and a stale status", (t) => {
  const { change, errors } = fixture(t);
  change(delivery, (text) =>
    text.replace("ADR-002", "ADR-001").replace("002-delivery.md", "001-values.md"),
  );
  const found = errors();
  assert.match(found, /ADR-001 already belongs to values/);
  assert.match(found, /ADR-001 status must be Accepted/);
  assert.match(found, /ADR-002 is not linked from any reference's Decisions/);
});

test("rejects a mislabelled decision, a wrong catalog area and an unknown reference", (t) => {
  const { change, errors } = fixture(t);
  change(`${SKILL}/references/values/example.md`, (text) =>
    text.concat("\n[ADR-001](../../decisions/002-delivery.md)\n"),
  );
  change(".agents/README.md", (text) =>
    text.replace(
      "[values](skills/novogent/references/values.md)",
      () => "[delivery](skills/novogent/references/delivery.md)",
    ),
  );
  change(`${SKILL}/evals/values.json`, (text) =>
    text.replace('"select":["values"]', '"select":["missing"]'),
  );
  const found = errors();
  assert.match(found, /ADR-001 label targets another record/);
  assert.match(found, /Catalog names delivery as the area of ADR-001, but values owns it/);
  assert.match(found, /Unknown reference: missing/);
});

test("rejects a superseded record, catalog drift and a record in another skill", (t) => {
  const { change, put, errors } = fixture(t);
  change(`${SKILL}/decisions/002-delivery.md`, (text) =>
    text.replace("> Status: Proposed", "> Status: Superseded"),
  );
  change(".agents/README.md", (text) =>
    text.replace("| Values | Accepted |", "| Old values | Accepted |"),
  );
  put(".agents/skills/vendor/decisions/003-stray.md", "# ADR-003: Stray\n");
  const found = errors();
  assert.match(found, /status must be Proposed or Accepted, not Superseded/);
  assert.match(found, /Catalog row disagrees with record: ADR-001/);
  assert.match(found, /Only the novogent skill holds decisions/);
});

test("rejects a record missing from the catalog and a duplicate ID", (t) => {
  const { change, put, read, errors } = fixture(t);
  change(".agents/README.md", (text) => text.replace(/^\| \[ADR-002\].*\n/m, ""));
  put(`${SKILL}/decisions/001-copy.md`, read(`${SKILL}/decisions/001-values.md`));
  const found = errors();
  assert.match(found, /Missing catalog row: ADR-002/);
  assert.match(found, /duplicate ADR-001; also .*001-copy\.md/);
});

test("rejects contradictory cases and cases without a reference, and preserves files", (t) => {
  const { change, put, read, errors } = fixture(t);
  const path = `${SKILL}/evals/values.json`;
  change(path, (text) => {
    const cases = JSON.parse(text);
    cases[0].reject = ["values"];
    cases[1].id = cases[0].id;
    return JSON.stringify(cases);
  });
  put(`${SKILL}/evals/gone.json`, "[]");
  const before = read(path);
  const found = errors();
  assert.match(found, /Contradictory selection/);
  assert.match(found, /Duplicate case ID/);
  assert.match(found, /gone\.json: Cases must be named after a routed reference/);
  assert.equal(read(path), before);
});

test("rejects a symbolic link inside the skill rather than traversing it", (t) => {
  const { root, errors } = fixture(t);
  symlinkSync(join(root, SKILL, "references/values"), join(root, SKILL, "references/linked"));
  assert.match(errors(), /must be regular files/);
});

test("rejects unknown and conflicting CLI options", (t) => {
  const { run } = fixture(t);
  for (const args of [["--write"], ["--json", "--eval-input"], ["--json", "--json"]]) {
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /option/i);
  }
});

test("a reference that owns no decision leaves the section out", (t) => {
  const { change, root, run, errors } = fixture(t);
  rmSync(join(root, SKILL, "decisions/002-delivery.md"));
  change(".agents/README.md", (text) => text.replace(/^\| \[ADR-002\].*\n/m, ""));
  change(delivery, (text) => `${text.split("\n## Decisions")[0]}\n`);
  const without = run("--json");
  assert.equal(without.status, 0, without.stdout);
  change(delivery, (text) => `${text}\n## Decisions\n\nNone owned.\n`);
  assert.match(errors(), /drop the section without one/);
});

test("reads a decision's status from the Decisions section, not an earlier link", (t) => {
  const { change, run } = fixture(t);
  change(values, (text) =>
    text.replace(
      "## Failure handling",
      "Apply [ADR-001](../decisions/001-values.md) at the boundary.\n\n## Failure handling",
    ),
  );
  const result = run("--json");
  assert.equal(result.status, 0, result.stdout);
});

test("--staged ignores another contributor's unstaged file but not a staged one", (t) => {
  const { root, put, run } = fixture(t);
  const git = (...args) => spawnSync("git", ["-C", root, ...args], { encoding: "utf8" });
  git("init", "-q");
  git("add", "-A");
  const unlinked = `${SKILL}/references/values/draft.md`;
  put(unlinked, "# Draft\n\nAn unlinked topic still being written.\n");
  assert.equal(run().status, 1);
  const untracked = run("--staged");
  assert.equal(untracked.status, 0, untracked.stderr);
  git("add", unlinked);
  const stagedResult = run("--staged");
  assert.equal(stagedResult.status, 1);
  assert.match(stagedResult.stderr, /draft\.md: A topic must be linked/);
});
