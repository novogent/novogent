import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { putDecisions } from "./helpers/decision-fixture.mjs";
const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const command = JSON.parse(readFileSync(join(repository, "package.json"), "utf8")).scripts[
  "skills:check"
];
const [runtime, script] = command.split(" ");

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "novogent-skills-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function put(path, content) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  putDecisions(put);
  for (const name of ["brainstorming", "commit-work"]) {
    put(
      `.agents/skills/${name}/SKILL.md`,
      `---\nname: ${name}\ndescription: "A bounded companion procedure."\n---\n# Companion\n`,
    );
  }
  function addSkill(name, decision, status) {
    put(
      `.agents/skills/${name}/SKILL.md`,
      `---\nname: ${name}\ndescription: "Use when reviewing ${name} behavior."\n---\n\n# Review behavior\n\n## Scope\n\nRead the current caller.\n\n## Procedure\n\n1. Inspect the owner.\n\n## References\n\nFor a caller example, read [the example](references/example.md).\n\n## Failure handling\n\nKeep failed verification open.\n\n## Completion\n\nObserve the caller result.\n\n## Decisions\n\n- [ADR-${decision.slice(0, 3)}](decisions/${decision}.md). ${status}.\n`,
    );
    put(
      `.agents/skills/${name}/references/example.md`,
      "# Caller example\n\nInspect the source caller and its failed result.\n",
    );
    put(
      `.agents/skills/${name}/evals/cases.json`,
      JSON.stringify([
        {
          id: `${name}-positive`,
          prompt: "Investigate the real scoped caller.",
          select: [name],
          reject: [],
          expected: ["Identify the caller and the failed state."],
        },
        {
          id: `${name}-negative`,
          prompt: "Only fix a README typo.",
          select: [],
          reject: [name],
          expected: ["Keep scope limited to the typo."],
        },
        {
          id: `${name}-failure`,
          prompt: "A retry lost its response. Plan recovery.",
          select: [name],
          reject: [],
          expected: ["Read the outcome before replay."],
        },
      ]),
    );
  }
  addSkill("ng-values", "001-values", "Accepted");
  addSkill("ng-delivery", "002-delivery", "Proposed");
  const run = (...args) =>
    spawnSync(runtime, [join(repository, script), "--root", root, ...args], {
      encoding: "utf8",
      timeout: 15000,
    });
  const change = (path, transform) => put(path, transform(readFileSync(join(root, path), "utf8")));
  return { root, put, run, change };
}

test("registered skill command validates a collection and emits blind evaluation input", (t) => {
  const { run, root } = fixture(t);
  const before = readFileSync(join(root, ".agents/skills/ng-values/SKILL.md"), "utf8");
  const result = run("--json");
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const data = JSON.parse(result.stdout);
  assert.equal(data.ok, true);
  assert.equal(data.summary.skills, 2);
  assert.equal(data.summary.decisions, 2);
  assert.equal(data.summary.cases, 6);
  assert.deepEqual(data.errors, []);
  const input = run("--eval-input");
  assert.equal(input.status, 0, input.stderr);
  const evaluation = JSON.parse(input.stdout);
  assert.equal(evaluation.descriptions.length, 2);
  assert.equal(evaluation.cases.length, 6);
  assert.deepEqual(Object.keys(evaluation.cases[0]).sort(), ["id", "prompt"]);
  assert.equal(readFileSync(join(root, ".agents/skills/ng-values/SKILL.md"), "utf8"), before);
});

test("rejects a broken local reference instead of emitting evaluation inputs", (t) => {
  const { change, run } = fixture(t);
  change(".agents/skills/ng-values/SKILL.md", (text) =>
    text.replace("references/example.md", "references/missing.md"),
  );
  const result = run("--eval-input");
  assert.equal(result.status, 1);
  const data = JSON.parse(result.stdout);
  assert.equal(data.ok, false);
  assert.ok(data.errors.some((error) => error.includes("references/missing.md")));
  assert.equal("cases" in data, false);
});

test("rejects duplicate YAML keys and aliases rather than selecting a convenient value", (t) => {
  const { change, run, put } = fixture(t);
  const path = ".agents/skills/ng-values/SKILL.md";
  change(path, (text) => text.replace("name: ng-values", "name: ng-values\nname: ng-delivery"));
  const duplicate = run("--json");
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stdout, /DUPLICATE_KEY/);
  put(path, "---\nname: &name ng-values\ndescription: *name\n---\n# Alias\n");
  const alias = run("--json");
  assert.equal(alias.status, 1);
  assert.match(alias.stdout, /alias/i);
});

test("rejects decision ownership outside the record's skill and mismatched status", (t) => {
  const { change, run } = fixture(t);
  change(".agents/skills/ng-delivery/SKILL.md", (text) =>
    text
      .replace("ADR-002", "ADR-001")
      .replace("decisions/002-delivery.md", "../ng-values/decisions/001-values.md"),
  );
  const result = run("--json");
  assert.equal(result.status, 1);
  const errors = JSON.parse(result.stdout).errors.join("\n");
  assert.match(errors, /ADR-001 lives in ng-values\/decisions/);
  assert.match(errors, /ADR-001 already has primary procedure owner/);
  assert.match(errors, /ADR-002 is not linked from its skill's Decisions/);
  assert.match(errors, /ADR-001 status must be Accepted/);
});

test("rejects mislabeled decisions, orphaned references and foreign skill names", (t) => {
  const { change, put, run } = fixture(t);
  change(".agents/skills/ng-values/SKILL.md", (text) =>
    text.replace("decisions/001-values.md", "../ng-delivery/decisions/002-delivery.md"),
  );
  put(".agents/skills/ng-values/references/orphan.md", "# Unreachable reference\n");
  change(".agents/skills/ng-values/evals/cases.json", (text) =>
    text.replace('"select":["ng-values"]', '"select":["ng-missing"]'),
  );
  const result = run("--json");
  assert.equal(result.status, 1);
  const errors = JSON.parse(result.stdout).errors.join("\n");
  assert.match(errors, /label targets another record/);
  assert.match(errors, /Supporting Markdown must be linked directly/);
  assert.match(errors, /Unknown skill: ng-missing/);
});

test("rejects superseded records, catalog drift and records outside ng-* skills", (t) => {
  const { change, put, run } = fixture(t);
  change(".agents/skills/ng-delivery/decisions/002-delivery.md", (text) =>
    text.replace("> Status: Proposed", "> Status: Superseded"),
  );
  change(".agents/README.md", (text) =>
    text.replace("| Values | Accepted |", "| Old values | Accepted |"),
  );
  put(".agents/skills/brainstorming/decisions/003-stray.md", "# ADR-003: Stray\n");
  const result = run("--json");
  assert.equal(result.status, 1);
  const errors = JSON.parse(result.stdout).errors.join("\n");
  assert.match(errors, /status must be Proposed or Accepted, not Superseded/);
  assert.match(errors, /Catalog row disagrees with record: ADR-001/);
  assert.match(errors, /Only ng-\* skills own decisions/);
});

test("rejects a record missing from the catalog and a duplicate ID in another skill", (t) => {
  const { change, put, run } = fixture(t);
  change(".agents/README.md", (text) => text.replace(/^\| \[ADR-002\].*\n/m, ""));
  put(".agents/skills/ng-values/decisions/001-copy.md", "# ADR-001: Copy\n");
  const result = run("--json");
  assert.equal(result.status, 1);
  const errors = JSON.parse(result.stdout).errors.join("\n");
  assert.match(errors, /Missing catalog row: ADR-002/);
  assert.match(errors, /001-copy\.md: exactly one Status is required/);
});

test("rejects contradictory scenarios and preserves files on failure", (t) => {
  const { change, run, root } = fixture(t);
  const path = ".agents/skills/ng-values/evals/cases.json";
  change(path, (text) => {
    const cases = JSON.parse(text);
    cases[0].reject = ["ng-values"];
    cases[1].id = cases[0].id;
    return JSON.stringify(cases);
  });
  const before = readFileSync(join(root, path), "utf8");
  const result = run("--json");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /Contradictory selection/);
  assert.match(result.stdout, /Duplicate case ID/);
  assert.equal(readFileSync(join(root, path), "utf8"), before);
});

test("rejects a symbolic skill directory rather than traversing it", (t) => {
  const { root, run } = fixture(t);
  symlinkSync(join(root, ".agents/skills/ng-values"), join(root, ".agents/skills/ng-link"));
  const result = run("--json");
  assert.equal(result.status, 1);
  assert.match(result.stdout, /regular directory/);
});

test("rejects unknown and conflicting CLI options", (t) => {
  const { run } = fixture(t);
  for (const args of [["--write"], ["--json", "--eval-input"], ["--json", "--json"]]) {
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /option/i);
  }
});

test("accepts a skill that owns no decision only when it says so", (t) => {
  const { change, root, run } = fixture(t);
  rmSync(join(root, ".agents/skills/ng-delivery/decisions"), {
    recursive: true,
  });
  change(".agents/README.md", (text) => text.replace(/^\| \[ADR-002\].*\n/m, ""));
  const decisions = (text) => text.split("## Decisions")[0] + "## Decisions\n\n";
  change(".agents/skills/ng-delivery/SKILL.md", (text) => `${decisions(text)}None owned.\n`);
  const owned = run("--json");
  assert.equal(owned.status, 0, owned.stdout);
  change(
    ".agents/skills/ng-delivery/SKILL.md",
    (text) => `${decisions(text)}Nothing to link here.\n`,
  );
  const prose = run("--json");
  assert.equal(prose.status, 1);
  assert.match(prose.stdout, /state \\"None owned.\\"/);
});

test("reads a decision's status from the Decisions section, not an earlier link", (t) => {
  const { change, run } = fixture(t);
  change(".agents/skills/ng-values/SKILL.md", (text) =>
    text.replace(
      "## Failure handling",
      "Apply [ADR-001](decisions/001-values.md) at the boundary.\n\n## Failure handling",
    ),
  );
  const result = run("--json");
  assert.equal(result.status, 0, result.stdout);
});

test("--staged ignores another contributor's unstaged skill file but not a staged one", (t) => {
  const { root, put, run } = fixture(t);
  const git = (...args) => spawnSync("git", ["-C", root, ...args], { encoding: "utf8" });
  git("init", "-q");
  git("add", "-A");
  const unlinked = ".agents/skills/ng-values/references/draft.md";
  put(unlinked, "# Draft\n\nAn unlinked reference still being written.\n");
  assert.equal(run().status, 1);
  const untracked = run("--staged");
  assert.equal(untracked.status, 0, untracked.stderr);
  git("add", unlinked);
  const stagedResult = run("--staged");
  assert.equal(stagedResult.status, 1);
  assert.match(stagedResult.stderr, /draft\.md: Supporting Markdown/);
});
