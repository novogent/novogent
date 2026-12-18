import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { checkEmoji, findEmoji, isExempt } from "../src/check-emoji.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const command = JSON.parse(readFileSync(join(repository, "package.json"), "utf8")).scripts[
  "emoji:check"
];
const [runtime, script] = command.split(" ");

// Built from code points so this file passes the check it tests.
const rocket = String.fromCodePoint(0x1f680);
const warningEmoji = `${String.fromCodePoint(0x26a0)}\u{fe0f}`;
const flagTr = String.fromCodePoint(0x1f1f9, 0x1f1f7);
const bs = "\\";

function repo(files, { stage = [] } = {}) {
  const root = mkdtempSync(join(tmpdir(), "emoji-check-"));
  execFileSync("git", ["init", "-q"], { cwd: root });
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  execFileSync("git", ["add", ...(stage.length ? stage : Object.keys(files))], {
    cwd: root,
  });
  return root;
}

test("finds literal emoji, flag pairs and variation-selector sequences", () => {
  assert.deepEqual(
    findEmoji(`ok\nconsole.log("${rocket} start");\nflag ${flagTr}\n${warningEmoji} careful`).map(
      (hit) => hit.line,
    ),
    [2, 3, 4],
  );
});

test("finds emoji written as escapes", () => {
  for (const escaped of [
    `name: "${bs}U0001F9EA Test"`,
    `{ icon: "${bs}u{1F4CB}" }`,
    `"${bs}uD83D${bs}uDE80"`,
    `"${bs}u26A0${bs}uFE0F"`,
    `<p>&#x${"1F4A1"};</p>`,
    `<p>&#${"128161"};</p>`,
  ])
    assert.equal(findEmoji(escaped).length, 1, escaped);
});

test("allows text symbols with default text presentation", () => {
  assert.deepEqual(findEmoji(`✓ done\n✕ close\n⚠ plain\n${bs}u2713 ${bs}u276F ${bs}u26A0`), []);
});

test("exempts imported skills, binaries and the lockfile, not owned skills", () => {
  assert.equal(isExempt(".agents/skills/turborepo/SKILL.md"), true);
  assert.equal(isExempt("apps/web/public/logo.png"), true);
  assert.equal(isExempt("pnpm-lock.yaml"), true);
  assert.equal(isExempt(".agents/skills/ng-data/SKILL.md"), false);
  assert.equal(isExempt(".agents/skills/commit-work/SKILL.md"), false);
  assert.equal(isExempt("docs/README.md"), false);
});

test("the CLI refuses a tracked emoji and names its line", () => {
  const root = repo({
    "src/a.ts": `export const a = 1;\nconsole.log("${rocket} go");\n`,
    ".agents/skills/vendor/SKILL.md": `${rocket} imported\n`,
  });
  try {
    const result = spawnSync(runtime, [join(repository, script), "--root", root], {
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /src\/a\.ts:2:/);
    assert.doesNotMatch(result.stderr, /vendor/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("--staged reads the index, not the working tree", () => {
  const root = repo(
    { "clean.md": "plain text\n", "dirty.md": `${rocket} later\n` },
    { stage: ["clean.md"] },
  );
  try {
    assert.equal(checkEmoji(root, { staged: true }).ok, true);
    writeFileSync(join(root, "clean.md"), `${rocket} unstaged\n`);
    assert.equal(checkEmoji(root, { staged: true }).ok, true);
    execFileSync("git", ["add", "dirty.md"], { cwd: root });
    const result = checkEmoji(root, { staged: true });
    assert.equal(result.ok, false);
    assert.deepEqual(result.errors, [`dirty.md:1: ${rocket} later`]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
