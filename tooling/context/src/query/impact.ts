import { execFileSync } from "node:child_process";

import { MODULE_SCOPE } from "../index/ast";
import { ROOT_DIR } from "../index/paths";
import type { ContextIndex, SymbolRef, UnitRecord } from "../index/types";
import { callGraph, type CallEdge } from "./calls";
import { findConsumers, isTestPath } from "./queries";

/** Changed lines of one file; `lines` absent means the whole file changed. */
export interface FileChange {
  file: string;
  lines?: [number, number][];
}

/** Where the changes came from, for the report header and its caveats. */
export type ChangeSource =
  | { kind: "paths"; paths: string[] }
  | { kind: "staged" }
  | { kind: "since"; ref: string }
  | { kind: "worktree" };

/**
 * New-side line ranges from `git diff -U0`. A pure deletion is recorded at the
 * line it happened before, so the declaration around it still counts as changed.
 */
export const parseDiff = (diff: string): FileChange[] => {
  const changes: FileChange[] = [];
  let current: FileChange | undefined;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) {
      const target = line.slice(4);
      current =
        target === "/dev/null" ? undefined : { file: target.replace(/^b\//, ""), lines: [] };
      if (current) changes.push(current);
      continue;
    }
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
    if (hunk && current?.lines) {
      const start = Number(hunk[1]);
      const count = hunk[2] === undefined ? 1 : Number(hunk[2]);
      current.lines.push(count === 0 ? [start, start] : [start, start + count - 1]);
    }
  }
  return changes;
};

const git = (args: string[]): string =>
  execFileSync("git", args, {
    cwd: ROOT_DIR,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });

/** Read the changes a source names from git; untracked files count whole in the worktree mode. */
export const readChanges = (source: ChangeSource): FileChange[] => {
  if (source.kind === "paths")
    return source.paths.map((path) => ({
      file: path.replace(/^\.\//, "").replace(/\/$/, ""),
    }));
  const diffArgs = ["diff", "--no-color", "--no-ext-diff", "-U0"];
  if (source.kind === "staged") return parseDiff(git([...diffArgs, "--cached"]));
  if (source.kind === "since") return parseDiff(git([...diffArgs, source.ref]));
  const tracked = parseDiff(git([...diffArgs, "HEAD"]));
  const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"])
    .split("\0")
    .filter(Boolean)
    .map((file) => ({ file }));
  return [...tracked, ...untracked];
};

export interface ImpactOptions {
  /** Caller levels to follow from each changed declaration; default 3. */
  depth?: number;
}

export interface ReachedDeclaration {
  ref: SymbolRef;
  depth: number;
}

export interface PackageImpact {
  name: string;
  dir: string;
  /** Test files of this package to run, relative to its directory. */
  tests: string[];
  /** Test runner command when the package's `test` script takes file arguments. */
  runsFiles: boolean;
  /** Whether the manifest declares a `check-types` script to run. */
  typecheck: boolean;
}

export interface Impact {
  changed: SymbolRef[];
  /** Changed files the index does not parse (non-TypeScript, generated, deleted). */
  unindexed: string[];
  /** Changed lines outside any declaration (imports, comments), per file. */
  outside: Record<string, number>;
  direct: CallEdge[];
  reached: ReachedDeclaration[];
  truncated: boolean;
  /** Files importing a changed file only for types: typecheck-affected, never reached by calls. */
  typeImporters: string[];
  packages: PackageImpact[];
}

const REACHED_LIMIT = 5_000;

// Fixtures and helpers under tests/ are reached like source; only spec files are handed to a runner.
const isRunnableTest = (path: string): boolean => /\.(test|spec)\.[cm]?[jt]sx?$/.test(path);

const key = (ref: SymbolRef): string => `${ref.file}\0${ref.name}`;

const overlaps = (lines: [number, number][], span: { line: number; endLine: number }): boolean =>
  lines.some(([start, end]) => start <= span.endLine && end >= span.line);

/** The top-level declarations a change touches, plus what fell outside them. */
export const changedDeclarations = (
  index: ContextIndex,
  changes: FileChange[],
): Pick<Impact, "changed" | "unindexed" | "outside"> => {
  const changed: SymbolRef[] = [];
  const unindexed: string[] = [];
  const outside: Record<string, number> = {};
  const seen = new Set<string>();
  for (const change of changes) {
    const record = index.files[change.file];
    if (!record) {
      unindexed.push(change.file);
      continue;
    }
    const touched = change.lines
      ? record.declarations.filter((span) => overlaps(change.lines ?? [], span))
      : record.declarations;
    for (const span of touched) {
      const ref = { file: record.path, name: span.name };
      if (seen.has(key(ref))) continue;
      seen.add(key(ref));
      changed.push(ref);
    }
    const missed = (change.lines ?? []).filter(
      ([start, end]) => !record.declarations.some((span) => overlaps([[start, end]], span)),
    ).length;
    if (missed) outside[record.path] = missed;
  }
  return { changed, unindexed, outside };
};

/** Reverse call edges, exact callee first and whole-module (`import()`, bare namespace) uses by file. */
const reverseGraph = (index: ContextIndex): ((ref: SymbolRef) => CallEdge[]) => {
  const byCallee = new Map<string, CallEdge[]>();
  const byModule = new Map<string, CallEdge[]>();
  for (const edge of callGraph(index)) {
    if (!edge.callee) continue;
    if (edge.callee.name === "*") {
      if (edge.caller.file === edge.callee.file) continue;
      byModule.set(edge.callee.file, [...(byModule.get(edge.callee.file) ?? []), edge]);
    } else {
      const callee = key(edge.callee);
      byCallee.set(callee, [...(byCallee.get(callee) ?? []), edge]);
    }
  }
  return (ref) => [
    ...(byCallee.get(key(ref)) ?? []),
    ...(ref.name === MODULE_SCOPE ? [] : (byModule.get(ref.file) ?? [])),
  ];
};

const unitOf = (index: ContextIndex, file: string): UnitRecord | undefined => {
  const name = index.files[file]?.unit;
  return name ? index.units[name] : undefined;
};

/**
 * Follow callers from each changed declaration up to `depth` levels, then name
 * the packages to typecheck and the test files that reach a change by a call
 * or import one of the changed or reached files.
 */
export const analyzeImpact = (
  index: ContextIndex,
  changes: FileChange[],
  options: ImpactOptions = {},
): Impact => {
  const depth = options.depth ?? 3;
  const { changed, unindexed, outside } = changedDeclarations(index, changes);
  const callersOf = reverseGraph(index);
  const reached = new Map<string, ReachedDeclaration>();
  const changedKeys = new Set(changed.map(key));
  const direct: CallEdge[] = [];
  let truncated = false;
  let frontier: SymbolRef[] = changed;
  for (let level = 1; level <= depth && frontier.length; level++) {
    const next: SymbolRef[] = [];
    for (const ref of frontier) {
      for (const edge of callersOf(ref)) {
        if (level === 1 && !changedKeys.has(key(edge.caller))) direct.push(edge);
        const caller = edge.caller;
        if (changedKeys.has(key(caller)) || reached.has(key(caller))) continue;
        if (reached.size >= REACHED_LIMIT) {
          truncated = true;
          continue;
        }
        reached.set(key(caller), { ref: caller, depth: level });
        // A top-level statement is a registration or side effect, not a callable to follow further.
        if (caller.name !== MODULE_SCOPE) next.push(caller);
      }
    }
    frontier = next;
  }

  const touchedFiles = new Set([
    ...changed.map((ref) => ref.file),
    ...[...reached.values()].map((entry) => entry.ref.file),
  ]);
  const tests = new Set([...touchedFiles].filter(isRunnableTest));
  for (const record of Object.values(index.files))
    if (
      isRunnableTest(record.path) &&
      record.imports.some((entry) => entry.resolved && touchedFiles.has(entry.resolved))
    )
      tests.add(record.path);
  // Types have no call edges; their consumers are found through imports, barrels included.
  const typeImporters = new Set<string>();
  for (const ref of changed) {
    const kind = index.files[ref.file]?.exports.find((entry) => entry.name === ref.name)?.kind;
    if (kind !== "type" && kind !== "interface") continue;
    for (const consumer of findConsumers(index, ref)) {
      if (isRunnableTest(consumer.file)) tests.add(consumer.file);
      else if (!isTestPath(consumer.file) && !touchedFiles.has(consumer.file))
        typeImporters.add(consumer.file);
    }
  }

  const packages = new Map<string, PackageImpact>();
  for (const file of [...touchedFiles, ...typeImporters, ...tests]) {
    // A reached declaration in a file outside every workspace unit has no package to check.
    const unit = unitOf(index, file);
    if (!unit || packages.has(unit.name)) continue;
    packages.set(unit.name, {
      name: unit.name,
      dir: unit.dir,
      tests: [],
      // heavy-lock passes its arguments through to the runner it wraps.
      runsFiles: /^(heavy-lock\s+)?vitest\b/.test(unit.scripts.test ?? ""),
      typecheck: Boolean(unit.scripts["check-types"]),
    });
  }
  for (const file of tests) {
    const impact = packages.get(unitOf(index, file)?.name ?? "");
    if (impact) impact.tests.push(file.slice(impact.dir.length + 1));
  }
  for (const impact of packages.values()) impact.tests.sort();

  return {
    changed,
    unindexed,
    outside,
    direct: direct.sort((a, b) => a.caller.file.localeCompare(b.caller.file) || a.line - b.line),
    reached: [...reached.values()].sort(
      (a, b) => a.depth - b.depth || a.ref.file.localeCompare(b.ref.file),
    ),
    truncated,
    typeImporters: [...typeImporters].sort(),
    packages: [...packages.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
};
