import { test } from "node:test";
import assert from "node:assert/strict";
import {
  linkSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { queryRecords } from "../src/work-engine.mjs";
import {
  brief,
  cli,
  create,
  edit,
  fixture,
  get,
  installCli,
  readyTask,
  transition,
} from "./helpers/work-fixture.mjs";

test("strict metadata rejects malformed, ambiguous, unknown and incompatible records", () => {
  const cases = [
    [
      "missing frontmatter",
      (source) => source.slice(source.indexOf("# Sample")),
      "INVALID_METADATA",
    ],
    [
      "unknown key",
      (source) => source.replace("schemaVersion: 1", "schemaVersion: 1\nsurprise: true"),
      "INVALID_METADATA",
    ],
    [
      "unknown schema",
      (source) => source.replace("schemaVersion: 1", "schemaVersion: 2"),
      "UNSUPPORTED_SCHEMA",
    ],
    [
      "duplicate key",
      (source) => source.replace("status: draft", "status: draft\nstatus: done"),
      "INVALID_METADATA",
    ],
    [
      "aliases",
      (source) =>
        source
          .replace("owner: null", "owner: &owner null")
          .replace("reason: null", "reason: *owner"),
      "INVALID_METADATA",
    ],
    [
      "custom tag",
      (source) => source.replace("priority: normal", "priority: !custom normal"),
      "INVALID_METADATA",
    ],
    [
      "unknown status",
      (source) => source.replace("status: draft", "status: shipping"),
      "INVALID_STATUS",
    ],
    [
      "owner mismatch",
      (source) => source.replace("owner: null", "owner: agent-a"),
      "INVALID_OWNER",
    ],
    [
      "wrong type",
      (source) => source.replace("dependsOn: []", "dependsOn: null"),
      "INVALID_DEPENDENCIES",
    ],
    ["broken history", (source) => source.replace("to: draft", "to: done"), "INVALID_HISTORY"],
    ["conflict marker", (source) => `${source}\n<<<<<<< HEAD\n`, "INVALID_DOCUMENT"],
    ["missing section", (source) => source.replace("## Scope", "## Bounds"), "INVALID_DOCUMENT"],
    ["duplicate section", (source) => `${source}\n## Scope\n`, "INVALID_DOCUMENT"],
    ["unclosed code fence", (source) => `${source}\n\`\`\`\n`, "INVALID_DOCUMENT"],
  ];
  for (const [name, corrupt, code] of cases) {
    const root = fixture();
    const record = create(root);
    const path = join(root, record.path);
    const invalid = corrupt(readFileSync(path, "utf8"));
    writeFileSync(path, invalid);
    assert.throws(() => queryRecords({ root }), { code }, name);
    assert.throws(() => create(root), { code }, `${name}: mutations must refuse invalid storage`);
    assert.equal(readFileSync(path, "utf8"), invalid);
  }
});

test("duplicate IDs across kinds and terminal records are detected rather than overwritten", () => {
  const root = fixture();
  const task = create(root, { generateId: () => "aaaaaaaa" });
  transition(root, task, "cancelled", { reason: "Retained cancelled task." });
  const plan = create(root, { kind: "plan", generateId: () => "bbbbbbbb" });
  renameSync(join(root, plan.path), join(root, plan.path.replace("bbbbbbbb", "aaaaaaaa")));
  assert.throws(() => queryRecords({ root }), { code: "DUPLICATE_ID" });
});

test("dependency edits reject missing references, wrong kinds, self-cycles and longer cycles atomically", () => {
  const root = fixture();
  const a = create(root, { name: "First" });
  const b = create(root, { name: "Second", dependsOn: [a.id] });
  const plan = create(root, { kind: "plan" });
  for (const [id, code] of [
    ["zzzzzzzz", "MISSING_REFERENCE"],
    [plan.id, "WRONG_REFERENCE_KIND"],
    [a.id, "DEPENDENCY_CYCLE"],
    [b.id, "DEPENDENCY_CYCLE"],
  ]) {
    assert.throws(() => edit(root, a, { dependsOn: [id] }), { code });
    assert.equal(get(root, a).hash, a.hash);
  }
  assert.throws(() => edit(root, a, { plan: b.id }), { code: "INVALID_PLAN" });
});

test("combined plan and task prerequisites cannot introduce a hidden completion deadlock", () => {
  const root = fixture();
  const a = create(root, { kind: "plan", name: "First plan" });
  const b = create(root, {
    kind: "plan",
    name: "Second plan",
    dependsOn: [a.id],
  });
  const taskA = create(root, { plan: a.id });
  const taskB = create(root, { plan: b.id });
  assert.throws(() => edit(root, taskA, { dependsOn: [taskB.id] }), {
    code: "DEPENDENCY_CYCLE",
  });
  assert.deepEqual(get(root, taskA).dependsOn, []);
});

test("names, dates, non-record entries, hard links and symlinks fail closed", () => {
  for (const name of [
    "bad-name.md",
    "2026-02-30-invalid-aaaaaaaa.md",
    "2026-09-12-UPPER-aaaaaaaa.md",
  ]) {
    const root = fixture();
    const record = create(root);
    renameSync(join(root, record.path), join(root, "docs/work/tasks", name));
    assert.throws(() => queryRecords({ root }), { code: "INVALID_FILENAME" });
  }
  const nested = fixture();
  mkdirSync(join(nested, "docs/work/tasks/nested"));
  assert.throws(() => queryRecords({ root: nested }), {
    code: "UNEXPECTED_ENTRY",
  });
  const linked = fixture();
  const record = create(linked);
  linkSync(join(linked, record.path), join(linked, "hard-link.md"));
  assert.throws(() => queryRecords({ root: linked }), { code: "UNSAFE_FILE" });
  const symlinked = fixture();
  symlinkSync(
    join(linked, record.path),
    join(symlinked, "docs/work/tasks/2026-09-12-link-aaaaaaaa.md"),
  );
  assert.throws(() => queryRecords({ root: symlinked }), { code: "ELOOP" });
});

test("oversized and invalid UTF-8 records are rejected before parsing", () => {
  const root = fixture();
  const task = create(root);
  const path = join(root, task.path);
  writeFileSync(path, Buffer.alloc(1024 * 1024 + 1, "a"));
  assert.throws(() => queryRecords({ root }), { code: "RECORD_TOO_LARGE" });
  writeFileSync(path, Buffer.from([0xc3, 0x28]));
  assert.throws(() => queryRecords({ root }), { code: "INVALID_UTF8" });
});

test("headings and acceptance hidden in comments or code cannot satisfy readiness", () => {
  const root = fixture();
  const task = create(root);
  const empty = brief().replace(
    "- [ ] An operator receives one alert when stock crosses the threshold.",
    "```markdown\n- [x] Fake acceptance in a code example.\n```",
  );
  const edited = edit(root, task, { body: empty });
  assert.throws(() => transition(root, edited, "ready"), {
    code: "INCOMPLETE_BRIEF",
  });
  const comments = edit(root, edited, {
    body: brief().replace("Deliver stock alerts to the operator.", "<!-- fake objective -->"),
  });
  assert.throws(() => transition(root, comments, "ready"), {
    code: "INCOMPLETE_BRIEF",
  });
  const blankCheckbox = edit(root, comments, {
    body: brief().replace("## Verification", "- [ ]\n\n## Verification"),
  });
  assert.throws(() => transition(root, blankCheckbox, "ready"), {
    code: "INCOMPLETE_BRIEF",
  });
});

test("clock regression and unsafe scope changes leave the source unchanged", () => {
  const root = fixture();
  const task = readyTask(root);
  assert.throws(
    () =>
      edit(root, task, {
        priority: "high",
        now: () => new Date("2020-01-01T00:00:00.000Z"),
      }),
    { code: "INVALID_HISTORY" },
  );
  assert.throws(() => edit(root, task, { dependsOn: [] }), {
    code: "SCOPE_LOCKED",
  });
  assert.throws(() => transition(root, task, "draft"), {
    code: "REASON_REQUIRED",
  });
  assert.equal(get(root, task).hash, task.hash);
});

test("nested acceptance cannot be hidden and code-block verification stays frozen", () => {
  const root = fixture();
  const task = create(root);
  assert.throws(
    () =>
      edit(root, task, {
        body: brief().replace(
          "## Verification",
          "  - [ ] A hidden unchecked requirement.\n\n## Verification",
        ),
      }),
    { code: "INVALID_DOCUMENT" },
  );
  const code = brief().replace("## Evidence", "```sh\npnpm verify:consumer\n```\n\n## Evidence");
  const ready = transition(root, edit(root, task, { body: code }), "ready");
  assert.throws(() => edit(root, ready, { body: code.replace("pnpm verify:consumer", "true") }), {
    code: "SCOPE_LOCKED",
  });
  assert.equal(get(root, ready).hash, ready.hash);
});

test("CLI listing is bounded, reports totals, and rejects misspelled or inapplicable options", () => {
  const root = fixture();
  installCli(root);
  create(root, { name: "First" });
  create(root, { name: "Second" });
  const result = cli(root, ["list", "--limit", "1", "--json"]);
  assert.equal(result.status, 0, result.stderr);
  const { data } = JSON.parse(result.stdout);
  assert.equal(data.records.length, 1);
  assert.equal(data.total, 2);
  assert.equal(data.hasMore, true);
  assert.equal(Object.hasOwn(data.records[0], "body"), false);
  assert.equal(Object.hasOwn(data.records[0], "history"), false);
  const second = JSON.parse(
    cli(root, ["list", "--limit", "1", "--offset", "1", "--json"]).stdout,
  ).data;
  assert.equal(second.hasMore, false);
  assert.notEqual(second.records[0].id, data.records[0].id);
  for (const args of [
    ["list", "--limit", "101"],
    ["list", "--offset", "-1"],
    ["list", "--status", "don"],
    ["check", "--kind", "task"],
    ["show", "--name", "sample"],
    ["unknown"],
  ]) {
    const failed = cli(root, [...args, "--json"]);
    assert.equal(failed.status, 1, failed.stdout);
    assert.equal(JSON.parse(failed.stderr).ok, false);
  }
  assert.equal(readdirSync(join(root, "docs/work/tasks")).length, 2);
});
