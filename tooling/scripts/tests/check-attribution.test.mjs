import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { checkAttribution, findAttribution } from "../src/check-attribution.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const command = JSON.parse(readFileSync(join(repository, "package.json"), "utf8")).scripts[
  "attribution:check"
];
const [runtime, script] = command.split(" ");

// Lines as they stood in AGENTS.md, a decision record and a commit message at 44f3e80.
const PAST = [
  "Until the maintainer reopens native work, features are built for web and desktop only (maintainer decision, 2026-11-30).",
  "- **Ship fast, verify once.** The maintainer wants the product out fast (2026-12-02), so until the first release",
  "Reply in the language the maintainer writes in; the maintainer usually writes Turkish.",
  "> Basis: Maintainer request of 2026-11-28 to replicate the agentic development setup of the maintainer's other repository",
  "The maintainer corrected a development template whose clients, Bots, leads",
];

const ROLE = [
  "Create real records only when the maintainer requests work records.",
  "Reply in the language the maintainer writes in.",
  "precedence runs: explicit maintainer amendment → accepted architecture decision",
  "- **Standing maintainer amendment.** Engineering judgment inside a requested outcome is delegated",
  "When the maintainer asks for visual evidence, `pnpm smoke --evidence <spec>` runs once.",
];

function repo(files) {
  const root = mkdtempSync(join(tmpdir(), "attribution-check-"));
  execFileSync("git", ["init", "-q"], { cwd: root });
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  execFileSync("git", ["add", ...Object.keys(files)], { cwd: root });
  return root;
}

test("refuses each attribution that reached the repository", () => {
  for (const line of PAST) assert.equal(findAttribution(line).length, 1, line);
});

test("allows the maintainer as a role in a present-tense condition", () => {
  assert.deepEqual(findAttribution(ROLE.join("\n")), []);
});

test("the CLI names the line in a tracked file and skips vendor skills", () => {
  const root = repo({
    "docs/a.md": `# A\n\n${PAST[1]}\n`,
    ".agents/skills/vendor/SKILL.md": `${PAST[0]}\n`,
    "docs/b.md": `${ROLE[0]}\n`,
  });
  try {
    const result = spawnSync(runtime, [join(repository, script), "--root", root], {
      encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /docs\/a\.md:3:/);
    assert.doesNotMatch(result.stderr, /vendor|docs\/b\.md/);
    assert.equal(checkAttribution(root).errors.length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("--message checks a commit message and ignores git's comment lines", () => {
  const root = mkdtempSync(join(tmpdir(), "attribution-message-"));
  try {
    const file = join(root, "COMMIT_EDITMSG");
    writeFileSync(file, `docs: tidy\n\n${ROLE[0]}\n# ${PAST[4]}\n`);
    const clean = spawnSync(runtime, [join(repository, script), "--message", file], {
      encoding: "utf8",
    });
    assert.equal(clean.status, 0, clean.stderr);
    writeFileSync(file, `docs: tidy\n\n${PAST[4]}\n`);
    const refused = spawnSync(runtime, [join(repository, script), "--message", file], {
      encoding: "utf8",
    });
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /commit message:3:/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
