import { existsSync } from "node:fs";
import { join, posix, resolve } from "node:path";

import type * as TS from "typescript";

import ts from "../compiler";
import type { CheckDefinition, Violation } from "../types";
import { isTestFile } from "../utils";

/**
 * Check: tsconfig test coverage
 *
 * A package's `check-types` reads only the files its `tsconfig.json` includes. Node's type
 * stripping and vitest both run a test without checking its types, so a test file outside the
 * project can call a removed export or pass the wrong shape and still look green until the exact
 * line executes. This check asks the TypeScript compiler which files the nearest tsconfig.json
 * includes, after `extends`, `include` and `exclude`, and refuses a TypeScript test it leaves out.
 * Earlier exclusions are in the baseline, which only shrinks.
 */

const CHECK_ID = "tsconfig-test-coverage";

/** The files of each tsconfig.json, parsed once per run. */
const projectFiles = new Map<string, Set<string> | null>();

const filesOf = (configPath: string): Set<string> | null => {
  if (projectFiles.has(configPath)) return projectFiles.get(configPath) ?? null;
  let files: Set<string> | null = null;
  const host: TS.ParseConfigFileHost = {
    ...ts.sys,
    onUnRecoverableConfigFileDiagnostic: () => undefined,
  };
  const parsed = ts.getParsedCommandLineOfConfigFile(configPath, {}, host);
  if (parsed) files = new Set(parsed.fileNames.map((file) => resolve(file)));
  projectFiles.set(configPath, files);
  return files;
};

const nearestTsconfig = (repoRoot: string, relativePath: string): string | null => {
  for (
    let dir = posix.dirname(relativePath);
    dir !== "." && dir !== "/";
    dir = posix.dirname(dir)
  ) {
    const candidate = join(repoRoot, dir, "tsconfig.json");
    if (existsSync(candidate)) return `${dir}/tsconfig.json`;
    if (existsSync(join(repoRoot, dir, "package.json"))) return null;
  }
  return null;
};

export const tsconfigTestCoverage: CheckDefinition = {
  id: CHECK_ID,
  name: "tsconfig test coverage",
  severity: "error",
  baseline: true,
  fileFilter: (relativePath) =>
    isTestFile(relativePath) &&
    /\.[cm]?tsx?$/.test(relativePath) &&
    /^(apps|packages|tooling)\//.test(relativePath) &&
    !relativePath.includes("node_modules/"),

  check: (ctx): Violation[] => {
    const config = nearestTsconfig(ctx.repoRoot, ctx.relativePath);
    if (!config) return [];
    const files = filesOf(join(ctx.repoRoot, config));
    if (!files || files.has(resolve(ctx.filePath))) return [];
    return [
      {
        checkId: CHECK_ID,
        severity: "error",
        file: ctx.relativePath,
        line: 1,
        column: 1,
        message: `${config} does not include this test, so check-types never reads it.`,
        suggestion:
          "Include the test in the package's tsconfig (or a tsconfig its check-types script also runs) instead of excluding it.",
      },
    ];
  },
};
