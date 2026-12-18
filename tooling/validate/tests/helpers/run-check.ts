/**
 * Test harness for checks. A check fails in two independent ways: its `fileFilter` never admits
 * the files it is meant for, or its body misjudges a file it sees. `runCheck` refuses a path the
 * filter rejects, so a test cannot assert a finding the real runner would never produce; test the
 * filter itself with `filterAccepts`.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

import { parseFile } from "../../src/parser";
import type { CheckContext, CheckDefinition, RunMode, Violation } from "../../src/types";

export interface RunCheckOptions {
  /** Repository-relative path the content pretends to live at; drives `fileFilter`. */
  relativePath: string;
  content?: string;
  /** Every file of the run, for checks that reason across it. */
  runFiles?: string[];
  /** Absolute repository root; only matters for checks that read from disk. */
  repoRoot?: string;
  mode?: RunMode;
}

export const filterAccepts = (check: CheckDefinition, relativePath: string): boolean =>
  (check.extensions ?? [".ts", ".tsx", ".mts", ".cts"]).some((extension) =>
    relativePath.endsWith(extension),
  ) && check.fileFilter(relativePath);

/** Run one check on in-memory content; throws when the filter rejects the path. */
export const runCheck = (check: CheckDefinition, options: RunCheckOptions): Violation[] => {
  const { relativePath, content = "", runFiles, repoRoot = "/repo", mode = "all" } = options;
  if (!filterAccepts(check, relativePath)) {
    throw new Error(
      `Check "${check.id}" does not accept "${relativePath}"; the runner would never call it on this file.`,
    );
  }
  const filePath = resolve(repoRoot, relativePath);
  let parsed: ReturnType<typeof parseFile> | undefined;
  const context: CheckContext = {
    filePath,
    relativePath,
    get sourceFile() {
      parsed ??= parseFile(filePath, content);
      return parsed;
    },
    content,
    runFiles: runFiles ?? [relativePath],
    repoRoot,
    mode,
  };
  return check.check(context);
};

export const messages = (violations: Violation[]): string[] => violations.map((v) => v.message);

export interface FixtureTree {
  root: string;
  files: string[];
  cleanup: () => void;
}

/** Write a throwaway repository tree for checks that read sibling files through `repoRoot`. */
export const createFixtureTree = (files: Record<string, string>): FixtureTree => {
  const root = mkdtempSync(join(tmpdir(), "novogent-validate-"));
  for (const [relativePath, content] of Object.entries(files)) {
    const absolute = join(root, relativePath);
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, content, "utf8");
  }
  return {
    root,
    files: Object.keys(files),
    cleanup: () => rmSync(root, { recursive: true, force: true }),
  };
};

/** Run a check on one file of a fixture tree, read back from disk, with the tree as the run. */
export const runCheckInTree = (
  check: CheckDefinition,
  tree: FixtureTree,
  relativePath: string,
  mode: RunMode = "all",
): Violation[] =>
  runCheck(check, {
    relativePath,
    content: readFileSync(join(tree.root, relativePath), "utf8"),
    runFiles: tree.files,
    repoRoot: tree.root,
    mode,
  });

/** Run `body` with a fixture tree that is removed afterwards, whatever happens. */
export const withTree = <T>(files: Record<string, string>, body: (tree: FixtureTree) => T): T => {
  const tree = createFixtureTree(files);
  try {
    return body(tree);
  } finally {
    tree.cleanup();
  }
};
