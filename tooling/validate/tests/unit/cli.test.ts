/**
 * The CLI contract the edit hook and the pre-commit gate rely on: a named file is validated even
 * when git ignores it, and the exit code is 0 clean, 1 findings, 2 usage error.
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../../../..");
const TSX = join(ROOT, "node_modules/.bin/tsx");
const CLI = "tooling/validate/src/cli.ts";
// `dist` is git-ignored, so a whole-repository run never sees this fixture.
const FIXTURE_DIR = join(ROOT, "tooling/validate/dist/cli-test");

const cli = (...args: string[]) =>
  spawnSync(TSX, [CLI, ...args], {
    cwd: ROOT,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1" },
  });

afterAll(() => {
  rmSync(FIXTURE_DIR, { recursive: true, force: true });
  // Remove `dist` too when the fixture was all it held.
  try {
    rmdirSync(dirname(FIXTURE_DIR));
  } catch {
    // Not empty, or already gone.
  }
});

describe("validate CLI", () => {
  it("exits 0 on a clean file given as a positional path or --path", () => {
    const positional = cli("--check", "banned-imports", CLI);
    expect(positional.status).toBe(0);
    expect(positional.stdout).toContain("All checks passed");
    expect(cli("--check", "banned-imports", "--path", CLI).status).toBe(0);
  });

  it("exits 1 with the finding when a check fails", () => {
    mkdirSync(FIXTURE_DIR, { recursive: true });
    const file = join(FIXTURE_DIR, "banned.ts");
    writeFileSync(file, 'import axios from "axios";\nexport const client = axios;\n');
    const result = cli("--check", "banned-imports", "tooling/validate/dist/cli-test/banned.ts");
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('Banned package "axios"');
    expect(result.stdout).toContain("tooling/validate/dist/cli-test/banned.ts:1:");
  });

  it("exits 2 on a usage error", () => {
    expect(cli().status).toBe(2);
    expect(cli("tooling/validate/src/missing.ts").status).toBe(2);
    expect(cli("--all", "--staged").status).toBe(2);
    expect(cli("--check", "no-such-check", CLI).status).toBe(2);
    expect(cli("--frobnicate").status).toBe(2);
  });
});
