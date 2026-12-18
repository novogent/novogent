import type * as TS from "typescript";

/** One finding of one check. */
export interface Violation {
  checkId: string;
  severity: "error" | "warning";
  /** Repository-relative path. */
  file: string;
  line: number;
  column: number;
  message: string;
  suggestion?: string;
}

/**
 * What a check sees for one file. The AST is parsed on first access and shared by every check
 * that reads it, so a check that only looks at the path or the raw text costs no parse.
 */
export interface CheckContext {
  /** Absolute path. */
  filePath: string;
  /** Repository-relative path with forward slashes. */
  relativePath: string;
  readonly sourceFile: TS.SourceFile;
  /** The text being validated: the git index blob in staged mode, the working tree otherwise. */
  content: string;
  /** Every repository-relative path in this run, of any extension. */
  runFiles: string[];
  repoRoot: string;
  mode: RunMode;
}

export interface CheckDefinition {
  /** Kebab-case id; equals the module's file name under `src/checks`. */
  id: string;
  name: string;
  /** An error fails the run; a warning is reported and does not. */
  severity: "error" | "warning";
  /**
   * File extensions the runner feeds this check, with the dot. Defaults to the TypeScript
   * extensions. A check that reads `.css`, `.sql` or `.json` names them here.
   */
  extensions?: readonly string[];
  /** Return true when the check applies to this repository-relative path. */
  fileFilter: (relativePath: string) => boolean;
  /** Also run on generated artifacts the filter admits; only for a check that judges generated output. */
  includeGenerated?: boolean;
  /**
   * Compare each file's violation count with `baselines/<id>.json`. A file passes at exactly its
   * entry, fails above it, and fails below it until the entry is lowered, so the baseline only shrinks.
   */
  baseline?: boolean;
  check: (context: CheckContext) => Violation[];
}

/** `staged` reads the git index, `all` the whole repository, `path` the files and directories named. */
export type RunMode = "staged" | "all" | "path";

export interface CliOptions {
  mode: RunMode;
  /** Repository- or cwd-relative files and directories for `path` mode, in order. */
  paths?: string[];
  /** Restrict the run to these check ids. */
  only?: string[];
  /** Report every finding, ignoring the baselines. */
  ignoreBaselines?: boolean;
  /** With `all`: lower baseline entries to the current counts and drop stale entries; never raises. */
  shrinkBaselines?: boolean;
}

export interface ValidationResult {
  errors: Violation[];
  warnings: Violation[];
  /** Files the mode selected, before any check filter. */
  filesListed: number;
  filesChecked: number;
  checksRun: number;
  durationMs: number;
  /** Baseline files rewritten by `shrinkBaselines`. */
  baselinesWritten: string[];
}
