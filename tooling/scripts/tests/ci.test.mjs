import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { commandOf, markerPath, missingTargets, runGate, selectSteps, steps } from "../src/ci.mjs";
import { classifyCommand, isGreen } from "../src/hooks/git-guard.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const script = resolve(here, "../src/ci.mjs");
const repository = resolve(here, "../../..");

/** A committed repository whose gate is three trivial node steps. */
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "novogent-ci-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) =>
    spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", ...args], {
      cwd: root,
      encoding: "utf8",
    });
  git("init", "-q", "-b", "main");
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "fixture", scripts: {} }));
  writeFileSync(join(root, ".gitignore"), ".cache\n");
  git("add", "-A");
  git("commit", "-q", "-m", "init");
  const head = git("rev-parse", "HEAD").stdout.trim();
  return { root, git, head };
}

const node = (code) => ["node", "-e", code];
const gate = [
  { id: "one", title: "first", command: node("process.exit(0)") },
  // Children run with the lock marked as held, so their own heavy-lock calls run directly.
  {
    id: "lock",
    title: "lock env",
    command: node(
      "process.exit((process.env.HEAVY_LOCK_HELD ?? '').split(',').includes('heavy-check') ? 0 : 3)",
    ),
  },
  { id: "three", title: "third", command: node("process.exit(0)") },
];

const quiet = () => {};

test("the gate runs the brief's steps in order, ending with the turbo tasks", () => {
  assert.deepEqual(
    steps.map((step) => step.id),
    [
      "lint",
      "format",
      "agents",
      "skills",
      "work",
      "emoji",
      "attribution",
      "deps",
      "app-kit",
      "native",
      "migrations",
      "ctx",
      "validate",
      "dupes",
      "deadcode",
      "turbo",
    ],
  );
  assert.deepEqual(commandOf(steps.at(-1)), [
    "pnpm",
    "exec",
    "turbo",
    "run",
    "check-types",
    "test",
    "build",
  ]);
  assert.deepEqual(commandOf(steps.find((step) => step.id === "agents")), [
    "pnpm",
    "run",
    "agents:check",
  ]);
});

test("selects every step, a tail with --from or a subset with --only, and refuses unknown ids", () => {
  assert.equal(selectSteps().length, steps.length);
  assert.deepEqual(
    selectSteps({ from: "dupes" }).map((step) => step.id),
    ["dupes", "deadcode", "turbo"],
  );
  assert.deepEqual(
    selectSteps({ only: ["turbo", "lint"] }).map((step) => step.id),
    ["lint", "turbo"],
  );
  assert.throws(() => selectSteps({ only: ["lint", "typecheck"] }), /Unknown step: typecheck/);
  assert.throws(() => selectSteps({ from: "lint", only: ["lint"] }), /not both/);
});

test("names what a step lacks: a root script, a file, a filtered package or its script", (t) => {
  const { root } = fixture(t);
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "fixture",
      scripts: {
        "work:check": "node tooling/scripts/src/work-cli.mjs check",
        "ctx:check": "pnpm --filter @fixture/context ctx check",
        "deps:check": "pnpm --filter @fixture/ghost deps",
      },
    }),
  );
  writeFileSync(join(root, "pnpm-workspace.yaml"), "packages:\n  - tooling/*\n");
  mkdirSync(join(root, "tooling/context"), { recursive: true });
  writeFileSync(
    join(root, "tooling/context/package.json"),
    JSON.stringify({ name: "@fixture/context", scripts: { ctx: "tsx src/cli.ts" } }),
  );
  const missing = (id) =>
    missingTargets(
      steps.find((step) => step.id === id),
      root,
    );
  assert.deepEqual(missing("agents"), ["root script agents:check"]);
  assert.match(missing("work")[0], /^tooling\/scripts\/src\/work-cli\.mjs \(named by/);
  assert.match(
    missing("ctx")[0],
    /^tooling\/context\/src\/cli\.ts \(named by `tsx src\/cli\.ts`\)/,
  );
  assert.match(missing("deps")[0], /^workspace package @fixture\/ghost/);
  assert.match(missing("lint")[0], /^binary oxlint/);
  mkdirSync(join(root, "tooling/context/src"), { recursive: true });
  writeFileSync(join(root, "tooling/context/src/cli.ts"), "");
  assert.deepEqual(missing("ctx"), []);
});

test("every step of the real gate resolves to a script, file or binary that exists", () => {
  for (const step of steps) assert.deepEqual(missingTargets(step, repository), [], step.id);
});

test("a full pass on a clean tree writes the green marker the git guard reads", async (t) => {
  const { root, head } = fixture(t);
  const lines = [];
  const result = await runGate({ root, all: gate, write: (line) => lines.push(line) });
  assert.equal(result.ok, true);
  assert.match(result.marker, /^Green: [0-9a-f]{12} passed every step/);
  assert.equal(isGreen(root, head), true);
  assert.equal(JSON.parse(readFileSync(markerPath(root, head), "utf8")).status, "green");
  assert.ok(lines.some((line) => /^<== lock PASS in \d+\.\d s$/.test(line)));
  assert.ok(lines.some((line) => /^Total \d+\.\d s\. All selected steps passed\.$/.test(line)));
  assert.equal(classifyCommand("git push origin main", { cwd: root, root }).blocked, false);
});

test("stops at the first failure and writes no marker", async (t) => {
  const { root, head } = fixture(t);
  const failing = [
    gate[0],
    { id: "two", title: "fails", command: node("process.exit(5)") },
    gate[2],
  ];
  const result = await runGate({ root, all: failing, write: quiet });
  assert.equal(result.ok, false);
  assert.deepEqual(
    result.results.map(({ id, status, detail }) => [id, status, detail]),
    [
      ["one", "passed", undefined],
      ["two", "failed", "exit 5"],
      ["three", "not run", undefined],
    ],
  );
  assert.match(result.marker, /two, three have not passed/);
  assert.equal(existsSync(markerPath(root, head)), false);
  assert.equal(classifyCommand("git push origin main", { cwd: root, root }).blocked, true);
});

test("a step whose target is missing fails loudly instead of being skipped", async (t) => {
  const { root } = fixture(t);
  const missing = [{ id: "ghost", title: "ghost", script: "ghost:check" }, gate[0]];
  const lines = [];
  const result = await runGate({ root, all: missing, write: (line) => lines.push(line) });
  assert.equal(result.ok, false);
  assert.equal(result.results[0].status, "failed");
  assert.match(result.results[0].detail, /missing root script ghost:check/);
  assert.equal(result.results[1].status, "not run");
  assert.ok(lines.some((line) => line.includes("cannot run: missing root script ghost:check")));
});

test("a tracked change keeps the marker away and the summary says why", async (t) => {
  const { root, head } = fixture(t);
  writeFileSync(join(root, "package.json"), JSON.stringify({ name: "changed" }));
  const result = await runGate({ root, all: gate, write: quiet });
  assert.equal(result.ok, true);
  assert.match(
    result.marker,
    /^No green marker: 1 tracked path\(s\) differ from HEAD \(package\.json\)/,
  );
  assert.equal(existsSync(markerPath(root, head)), false);
});

test("an untracked file does not count as a tracked change", async (t) => {
  const { root, head } = fixture(t);
  writeFileSync(join(root, "notes.txt"), "another contributor's scratch file\n");
  await runGate({ root, all: gate, write: quiet });
  assert.equal(isGreen(root, head), true);
});

test("a rerun with --from completes the marker for the same clean commit", async (t) => {
  const { root, head } = fixture(t);
  let flaky = 1;
  const execute = async (command) => (command.includes("third") ? flaky : 0);
  const withFlake = [gate[0], gate[1], { id: "three", title: "third", command: ["third"] }];
  const first = await runGate({ root, all: withFlake, write: quiet, execute });
  assert.equal(first.ok, false);
  assert.equal(isGreen(root, head), false);
  flaky = 0;
  const rerun = await runGate({
    root,
    all: withFlake,
    selected: withFlake.slice(2),
    write: quiet,
    execute,
  });
  assert.equal(rerun.ok, true);
  assert.match(rerun.marker, /^Green:/);
  assert.equal(isGreen(root, head), true);
});

test("the CLI lists the steps and refuses an unknown step without running anything", () => {
  const list = spawnSync(process.execPath, [script, "--list"], { encoding: "utf8" });
  assert.equal(list.status, 0, list.stderr);
  assert.equal(list.stdout.trim().split("\n").length, steps.length);
  assert.match(list.stdout, /^turbo\s+pnpm exec turbo run check-types test build/m);
  const unknown = spawnSync(process.execPath, [script, "--only", "typecheck"], {
    encoding: "utf8",
  });
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /Unknown step: typecheck/);
});

test("a gate relaunched under heavy-lock without its lock marked stops instead of relaunching", () => {
  const env = { ...process.env, NOVOGENT_CI_RELAUNCHED: "1" };
  delete env.HEAVY_LOCK_HELD;
  const relaunched = spawnSync(process.execPath, [script, "--only", "lint"], {
    encoding: "utf8",
    env,
    timeout: 20_000,
  });
  assert.equal(relaunched.status, 2, relaunched.stderr);
  assert.match(relaunched.stderr, /without marking its lock as held/);
});
