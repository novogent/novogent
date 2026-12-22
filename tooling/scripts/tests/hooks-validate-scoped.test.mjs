import { deepStrictEqual, match, strictEqual } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { afterEach, describe, it } from "node:test";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  VALIDATOR,
  isValidationTarget,
  trimOutput,
  validatorCommand,
} from "../src/hooks/validate-scoped.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const script = resolve(here, "../src/hooks/validate-scoped.mjs");

const scratch = [];
afterEach(() => {
  for (const directory of scratch.splice(0)) rmSync(directory, { recursive: true, force: true });
});

/** A repository whose `tsx` is a stub that prints its arguments and exits with `code`. */
const fixture = ({ validator = true, code = 0 } = {}) => {
  const root = mkdtempSync(join(tmpdir(), "novogent-validate-scoped-"));
  scratch.push(root);
  const tsx = join(root, "node_modules/.bin/tsx");
  mkdirSync(dirname(tsx), { recursive: true });
  writeFileSync(tsx, `#!/bin/sh\necho "finding in $*"\nexit ${code}\n`);
  chmodSync(tsx, 0o755);
  if (validator) {
    mkdirSync(join(root, dirname(VALIDATOR)), { recursive: true });
    writeFileSync(join(root, VALIDATOR), "");
  }
  return root;
};

const run = (root, path) =>
  spawnSync(process.execPath, [script], {
    input: JSON.stringify({
      hook_event_name: "PostToolUse",
      tool_name: "Write",
      tool_input: { file_path: join(root, path) },
    }),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
  });

describe("isValidationTarget", () => {
  for (const path of [
    "packages/db/src/schema/goals.ts",
    "apps/web/src/routes/_auth/index.tsx",
    "tooling/validate/src/cli.ts",
    "apps/web/src/index.css",
    "apps/web/package.json",
    "hermes-plugin/skills/guide/SKILL.md",
  ])
    it(`validates ${path}`, () => strictEqual(isValidationTarget(path), true));

  for (const path of [
    "packages/db/src/types.d.ts",
    "docs/README.md",
    "tooling/scripts/src/hooks/git-guard.mjs",
    ".claude/settings.json",
    "../outside/src.ts",
    undefined,
  ])
    it(`skips ${path}`, () => strictEqual(isValidationTarget(path), false));
});

describe("trimOutput", () => {
  it("strips ANSI colour and keeps the output intact when short", () => {
    strictEqual(trimOutput("\u001b[32m\u001b[1mAll checks passed\u001b[0m"), "All checks passed");
  });

  it("truncates long output and says how much was dropped", () => {
    const result = trimOutput(Array.from({ length: 50 }, (_, i) => `line ${i}`).join("\n"), 10);
    strictEqual(result.split("\n").length, 11);
    match(result, /… 40 more line\(s\)/);
  });
});

describe("validatorCommand", () => {
  it("runs the validator CLI on the one written file through the workspace tsx", () => {
    const root = fixture();
    deepStrictEqual(validatorCommand(root, "apps/web/src/main.tsx"), {
      command: join(root, "node_modules/.bin/tsx"),
      args: [VALIDATOR, "--path", "apps/web/src/main.tsx"],
    });
  });

  it("returns null while the validator CLI does not exist", () =>
    strictEqual(validatorCommand(fixture({ validator: false }), "apps/web/src/main.tsx"), null));
});

describe("validate-scoped CLI", () => {
  it("exits 0 silently for a file outside the validated roots", () => {
    const result = run(fixture({ code: 1 }), "docs/README.md");
    strictEqual(result.status, 0);
    strictEqual(result.stdout, "");
  });

  it("passes silently while the validator CLI does not exist", () => {
    const result = run(fixture({ validator: false, code: 1 }), "apps/web/src/main.tsx");
    strictEqual(result.status, 0);
    strictEqual(result.stdout, "");
  });

  it("passes when the validator finds nothing or reports a usage error", () => {
    strictEqual(run(fixture({ code: 0 }), "apps/web/src/main.tsx").status, 0);
    strictEqual(run(fixture({ code: 2 }), "apps/web/src/main.tsx").status, 0);
  });

  it("exits 2 with the findings for the written file", () => {
    const result = run(fixture({ code: 1 }), "apps/web/src/main.tsx");
    strictEqual(result.status, 2);
    match(
      result.stderr,
      /finding in tooling\/validate\/src\/cli\.ts --path apps\/web\/src\/main\.tsx/,
    );
    match(JSON.parse(result.stdout).hookSpecificOutput.additionalContext, /reported findings/);
  });
});
