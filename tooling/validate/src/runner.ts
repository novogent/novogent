import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

import type * as TS from "typescript";

import {
  BaselineError,
  applyBaseline,
  baselinePath,
  readBaseline,
  writeBaseline,
} from "./baseline";
import { checks as registeredChecks } from "./checks/index";
import { parseFile } from "./parser";
import type {
  CheckContext,
  CheckDefinition,
  CliOptions,
  ValidationResult,
  Violation,
} from "./types";
import { TYPESCRIPT_EXTENSIONS, extensionOf, isGeneratedArtifact } from "./utils";

/** A target that names nothing, or a request the mode cannot satisfy; the CLI exits 2. */
export class InvalidTargetError extends Error {}

/** The repository this validator belongs to; resolving from the module avoids a git call per run. */
export const REPO_ROOT = resolve(import.meta.dirname, "../../..");

const git = (repoRoot: string, args: string[], input?: string): string =>
  execFileSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    input,
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["pipe", "pipe", "pipe"],
  });

const nulList = (output: string): string[] =>
  output.split("\0").filter((entry) => entry.length > 0);

/** Tracked and untracked, not ignored, files under the given pathspecs. */
export const listFiles = (repoRoot: string, pathspecs: string[] = ["."]): string[] => [
  ...new Set(
    nulList(
      git(repoRoot, [
        "ls-files",
        "-z",
        "--cached",
        "--others",
        "--exclude-standard",
        "--",
        ...pathspecs,
      ]),
    ),
  ),
];

/** Staged paths that exist in the index after the commit (added, copied, modified, renamed). */
export const listStagedFiles = (repoRoot: string): string[] =>
  nulList(git(repoRoot, ["diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR"]));

/** Read many index blobs with one `git cat-file --batch`, so a large staged set stays one process. */
const readIndexBlobs = (repoRoot: string, paths: string[]): Map<string, string> => {
  const blobs = new Map<string, string>();
  if (paths.length === 0) return blobs;
  const output = execFileSync("git", ["cat-file", "--batch"], {
    cwd: repoRoot,
    input: paths.map((path) => `:${path}`).join("\n") + "\n",
    maxBuffer: 256 * 1024 * 1024,
  });
  let offset = 0;
  for (const path of paths) {
    const headerEnd = output.indexOf(10, offset);
    if (headerEnd === -1) break;
    const header = output.subarray(offset, headerEnd).toString("utf8");
    const size = Number(header.split(" ")[2]);
    if (header.endsWith(" missing") || !Number.isFinite(size)) {
      offset = headerEnd + 1;
      continue;
    }
    blobs.set(path, output.subarray(headerEnd + 1, headerEnd + 1 + size).toString("utf8"));
    offset = headerEnd + 1 + size + 1;
  }
  return blobs;
};

const toRepositoryPath = (repoRoot: string, cwd: string, target: string): string => {
  const absolute = isAbsolute(target) ? target : resolve(cwd, target);
  const relativePath = relative(repoRoot, absolute);
  if (relativePath.startsWith("..") || isAbsolute(relativePath)) {
    throw new InvalidTargetError(`${target} is outside the repository (${repoRoot}).`);
  }
  if (!existsSync(absolute)) {
    throw new InvalidTargetError(`${target} does not exist (resolved to ${absolute}).`);
  }
  return relativePath.split(sep).join("/");
};

/** Expand files and directories; a named file is validated even when git ignores it. */
const listPathTargets = (repoRoot: string, cwd: string, targets: string[]): string[] => {
  const files = new Set<string>();
  const directories: string[] = [];
  for (const target of targets) {
    const relativePath = toRepositoryPath(repoRoot, cwd, target);
    if (statSync(resolve(repoRoot, relativePath)).isDirectory()) {
      directories.push(relativePath === "" ? "." : relativePath);
    } else {
      files.add(relativePath);
    }
  }
  if (directories.length > 0) for (const file of listFiles(repoRoot, directories)) files.add(file);
  return [...files];
};

const checkExtensions = (check: CheckDefinition): readonly string[] =>
  check.extensions ?? TYPESCRIPT_EXTENSIONS;

const appliesTo = (check: CheckDefinition, file: string): boolean =>
  checkExtensions(check).includes(extensionOf(file)) &&
  (check.includeGenerated === true || !isGeneratedArtifact(file)) &&
  check.fileFilter(file);

export interface RunEnvironment {
  /** Defaults to the repository this validator lives in. */
  repoRoot?: string;
  /** Base for relative path targets; defaults to the process cwd. */
  cwd?: string;
  /** Defaults to the registry; tests pass their own. */
  checks?: CheckDefinition[];
}

interface FileRun {
  check: CheckDefinition;
  file: string;
  violations: Violation[];
}

/** Run every applicable check on the files the options select. */
export const runValidation = (
  options: CliOptions,
  environment: RunEnvironment = {},
): ValidationResult => {
  const start = performance.now();
  const repoRoot = environment.repoRoot ?? REPO_ROOT;
  const cwd = environment.cwd ?? process.cwd();
  const allChecks = environment.checks ?? registeredChecks;

  if (options.only) {
    const known = new Set(allChecks.map((check) => check.id));
    const unknown = options.only.filter((id) => !known.has(id));
    if (unknown.length > 0) throw new InvalidTargetError(`unknown check id: ${unknown.join(", ")}`);
  }
  if (options.shrinkBaselines && options.mode !== "all") {
    throw new InvalidTargetError(
      "--shrink-baselines needs --all: only a whole-repository run can tell a stale entry.",
    );
  }
  const activeChecks = options.only
    ? allChecks.filter((check) => options.only?.includes(check.id))
    : allChecks;

  let files: string[];
  switch (options.mode) {
    case "staged":
      files = listStagedFiles(repoRoot);
      break;
    case "all":
      files = listFiles(repoRoot).filter((file) => existsSync(resolve(repoRoot, file)));
      // The repository always holds files: an empty listing means git failed, not clean code.
      if (files.length === 0) {
        throw new InvalidTargetError(
          "--all listed no files; the run would pass without reading code.",
        );
      }
      break;
    case "path":
      if (!options.paths || options.paths.length === 0) {
        throw new InvalidTargetError("no file or directory given.");
      }
      files = listPathTargets(repoRoot, cwd, options.paths);
      break;
  }
  files.sort();

  const plan = files
    .map((file) => ({ file, fileChecks: activeChecks.filter((check) => appliesTo(check, file)) }))
    .filter(({ fileChecks }) => fileChecks.length > 0);

  const indexBlobs =
    options.mode === "staged"
      ? readIndexBlobs(
          repoRoot,
          plan.map(({ file }) => file),
        )
      : new Map<string, string>();

  const runs: FileRun[] = [];
  const ranFiles = new Map<string, Set<string>>();
  for (const { file, fileChecks } of plan) {
    const filePath = resolve(repoRoot, file);
    let content = indexBlobs.get(file);
    if (content === undefined) {
      if (options.mode === "staged" || !existsSync(filePath)) continue;
      try {
        content = readFileSync(filePath, "utf8");
      } catch {
        continue;
      }
    }
    let parsed: TS.SourceFile | undefined;
    const text = content;
    const context: CheckContext = {
      filePath,
      relativePath: file,
      get sourceFile() {
        parsed ??= parseFile(filePath, text);
        return parsed;
      },
      content: text,
      runFiles: files,
      repoRoot,
      mode: options.mode,
    };
    for (const check of fileChecks) {
      runs.push({ check, file, violations: check.check(context) });
      const seen = ranFiles.get(check.id) ?? new Set<string>();
      seen.add(file);
      ranFiles.set(check.id, seen);
    }
  }

  const violations: Violation[] = [];
  const baselinesWritten: string[] = [];
  const baselines = new Map<string, Record<string, number>>();
  for (const check of activeChecks) {
    if (!check.baseline || options.ignoreBaselines) continue;
    let entries: Record<string, number>;
    try {
      entries = readBaseline(repoRoot, check.id);
    } catch (error) {
      if (!(error instanceof BaselineError)) throw error;
      violations.push({
        checkId: check.id,
        severity: "error",
        file: baselinePath(check.id),
        line: 1,
        column: 1,
        message: error.message,
      });
      entries = {};
    }
    const ran = ranFiles.get(check.id) ?? new Set<string>();
    if (options.mode === "all") {
      const counts = new Map<string, number>();
      for (const run of runs) {
        if (run.check.id === check.id) counts.set(run.file, run.violations.length);
      }
      const stale = Object.keys(entries).filter((file) => !ran.has(file));
      if (options.shrinkBaselines) {
        const shrunk: Record<string, number> = {};
        for (const [file, allowed] of Object.entries(entries)) {
          const count = counts.get(file);
          if (count !== undefined && count > 0) shrunk[file] = Math.min(count, allowed);
        }
        if (JSON.stringify(shrunk) !== JSON.stringify(entries)) {
          writeBaseline(repoRoot, check.id, shrunk);
          baselinesWritten.push(baselinePath(check.id));
        }
        entries = shrunk;
      } else {
        for (const file of stale) {
          violations.push({
            checkId: check.id,
            severity: "error",
            file: baselinePath(check.id),
            line: 1,
            column: 1,
            message: `Baseline entry "${file}" names a file the check no longer reads.`,
            suggestion: `Remove the entry, or run \`pnpm validate --shrink-baselines\`.`,
          });
        }
      }
    }
    baselines.set(check.id, entries);
  }

  for (const run of runs) {
    const entries = baselines.get(run.check.id);
    violations.push(
      ...(entries === undefined
        ? run.violations
        : applyBaseline(run.check.id, run.file, run.violations, entries[run.file] ?? 0)),
    );
  }

  return {
    errors: violations.filter((violation) => violation.severity === "error"),
    warnings: violations.filter((violation) => violation.severity === "warning"),
    filesListed: files.length,
    filesChecked: new Set(runs.map((run) => run.file)).size,
    checksRun: runs.length,
    durationMs: Math.round(performance.now() - start),
    baselinesWritten,
  };
};
