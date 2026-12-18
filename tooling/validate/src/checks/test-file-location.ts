import { existsSync, readFileSync } from "node:fs";
import { dirname, join, matchesGlob, posix } from "node:path";

import ts from "../compiler";
import { literalText, parseFile, walkAst } from "../parser";
import type { CheckDefinition, Violation } from "../types";
import { SCRIPT_EXTENSIONS, isTestFile } from "../utils";
import { isRecord, readJson } from "../workspace";

/**
 * Check: Test file location
 *
 * A test runs only where its package's `test` script looks. Novogent packages keep tests beside
 * their source and run them with `node --test src/*.test.ts`, which does not descend into
 * subdirectories; tooling packages keep them under `tests/` and run vitest or `node --test`. A test
 * file outside those globs passes every review and never executes, because `turbo run test` only
 * runs each package's script. This check resolves the script of the nearest `package.json` and
 * refuses a test file that it does not select, or a package that has no `test` script.
 *
 * Understood runners: `node --test <globs>`, `tsx --test <globs>` (Node's runner behind tsx's loader)
 * and `vitest` (its `test.include`, or the vitest default). Another runner, or `--test` without
 * globs, is not judged. A package without a `test` script
 * passes only for Playwright specs that another of its scripts runs with `playwright test`.
 */

const CHECK_ID = "test-file-location";
const VITEST_DEFAULT = ["**/*.{test,spec}.?(c|m)[jt]s?(x)"];
const VITEST_CONFIGS = [
  "vitest.config.ts",
  "vitest.config.mts",
  "vitest.config.js",
  "vitest.config.mjs",
];

/** The nearest directory at or above the file that holds a package.json, within the repository. */
const owningPackage = (repoRoot: string, relativePath: string): string | null => {
  for (
    let dir = posix.dirname(relativePath);
    dir !== "." && dir !== "/";
    dir = posix.dirname(dir)
  ) {
    if (existsSync(join(repoRoot, dir, "package.json"))) return dir;
  }
  return null;
};

/** `test.include` of a vitest config, when it is written as a literal array. */
const vitestInclude = (packageDir: string): string[] => {
  for (const name of VITEST_CONFIGS) {
    const path = join(packageDir, name);
    if (!existsSync(path)) continue;
    const sourceFile = parseFile(path, readFileSync(path, "utf8"));
    let include: string[] | null = null;
    walkAst(sourceFile, (node) => {
      if (
        include === null &&
        ts.isPropertyAssignment(node) &&
        ts.isIdentifier(node.name) &&
        node.name.text === "include" &&
        ts.isArrayLiteralExpression(node.initializer)
      ) {
        const globs = node.initializer.elements.map((element) => literalText(element));
        if (globs.every((glob): glob is string => glob !== undefined)) include = globs;
      }
    });
    return include ?? VITEST_DEFAULT;
  }
  return VITEST_DEFAULT;
};

type Selection = { kind: "globs"; runner: string; globs: string[] } | { kind: "unknown" };

/** The globs a `test` script selects, relative to its package. */
export const testSelection = (script: string, packageDir: string): Selection => {
  const words = script.split(/\s+/).filter((word) => word.length > 0);
  const nodeTest = words.findIndex(
    (word, index) => word === "--test" && ["node", "tsx"].includes(words[index - 1] ?? ""),
  );
  if (nodeTest !== -1) {
    const runner = `${words[nodeTest - 1]} --test`;
    const globs: string[] = [];
    for (const word of words.slice(nodeTest + 1)) {
      if (["&&", "||", ";", "|"].includes(word)) break;
      // Flags and their values are not patterns; a pattern names a path or a glob.
      if (word.startsWith("-") || !/[*/.]/.test(word)) continue;
      globs.push(word.replace(/^["']|["']$/g, ""));
    }
    return globs.length > 0 ? { kind: "globs", runner, globs } : { kind: "unknown" };
  }
  if (words.includes("vitest")) {
    return { kind: "globs", runner: "vitest", globs: vitestInclude(packageDir) };
  }
  return { kind: "unknown" };
};

const selects = (glob: string, path: string): boolean =>
  matchesGlob(path, glob.replace(/^\.\//, ""));

export const testFileLocation: CheckDefinition = {
  id: CHECK_ID,
  name: "Test file location",
  severity: "error",
  extensions: SCRIPT_EXTENSIONS,
  fileFilter: (relativePath) =>
    isTestFile(relativePath) &&
    /^(apps|packages|tooling)\//.test(relativePath) &&
    !relativePath.includes("node_modules/") &&
    !relativePath.includes("/fixtures/"),

  check: (ctx): Violation[] => {
    const packageDir = owningPackage(ctx.repoRoot, ctx.relativePath);
    if (!packageDir) return [];
    const manifestPath = `${packageDir}/package.json`;
    const manifest = readJson(join(ctx.repoRoot, manifestPath));
    const scripts = isRecord(manifest) && isRecord(manifest.scripts) ? manifest.scripts : {};
    const script = scripts.test;
    const violation = (message: string, suggestion: string): Violation[] => [
      {
        checkId: CHECK_ID,
        severity: "error",
        file: ctx.relativePath,
        line: 1,
        column: 1,
        message,
        suggestion,
      },
    ];
    if (typeof script !== "string") {
      // Playwright specs run from their own scripts (`pnpm smoke`), not from `turbo run test`.
      const runsPlaywright = Object.values(scripts).some(
        (command) => typeof command === "string" && /\bplaywright test\b/.test(command),
      );
      if (runsPlaywright && /\.spec\.[cm]?[jt]sx?$/.test(ctx.relativePath)) return [];
      return violation(
        `${manifestPath} has no "test" script, so this test never runs.`,
        'Add a "test" script that runs it (through heavy-lock), or move the test to the package that owns the code.',
      );
    }
    const selection = testSelection(script, dirname(join(ctx.repoRoot, manifestPath)));
    if (selection.kind === "unknown") return [];
    const inPackage = posix.relative(packageDir, ctx.relativePath);
    if (selection.globs.some((glob) => selects(glob, inPackage))) return [];
    return violation(
      `${selection.runner} in ${manifestPath} selects ${selection.globs.join(", ")}, which does not include ${inPackage}; the test never runs.`,
      "Move the test to a path the script selects, or widen the script's glob.",
    );
  },
};
