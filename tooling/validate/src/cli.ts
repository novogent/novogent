#!/usr/bin/env tsx
/**
 * Novogent architecture validator: AST checks for the boundaries AGENTS.md names.
 *
 *   tsx tooling/validate/src/cli.ts --all          whole repository (`pnpm validate`)
 *   tsx tooling/validate/src/cli.ts --staged       the git index (`pnpm validate:staged`, pre-commit)
 *   tsx tooling/validate/src/cli.ts <file|dir>...  named paths (the edit hook passes one file)
 *
 * Exit codes: 0 no errors, 1 errors found, 2 usage error or a target that names nothing.
 */

import { checks } from "./checks/index";
import { printReport } from "./reporter";
import { InvalidTargetError, runValidation } from "./runner";
import type { CliOptions } from "./types";

const USAGE = `Novogent architecture validator

Usage:
  validate --all                 Validate every tracked and untracked (not ignored) file
  validate --staged              Validate the staged content of the files in the git index
  validate <file|dir>...         Validate the named files and directories
  validate --path <file|dir>     Same as a positional path; repeatable

Options:
  --check <id>                   Run only this check; repeatable
  --no-baseline                  Report every finding, including the ones a baseline admits
  --shrink-baselines             With --all: lower baseline entries to the current counts and
                                 remove stale entries; never raises an entry
  --list                         List the registered checks
  --help, -h                     Show this help

Exit codes: 0 no errors, 1 errors found, 2 usage error.
`;

// Annotated so control-flow analysis treats a call as terminating.
const fail: (message: string) => never = (message) => {
  process.stderr.write(`validate: ${message}\n`);
  process.exit(2);
};

const parseArgs = (args: string[]): CliOptions => {
  let mode: CliOptions["mode"] | undefined;
  const paths: string[] = [];
  const only: string[] = [];
  const options: Omit<CliOptions, "mode"> = {};
  const setMode = (next: CliOptions["mode"]) => {
    if (mode !== undefined && mode !== next) fail(`--${next} cannot be combined with --${mode}.`);
    mode = next;
  };
  const valueAfter = (index: number, flag: string): string => {
    const value = args[index + 1];
    // A valueless flag must not silently widen or narrow the scan.
    if (value === undefined || value.startsWith("--")) fail(`${flag} requires a value.`);
    return value;
  };

  for (let index = 0; index < args.length; index++) {
    const arg = args[index] ?? "";
    switch (arg) {
      case "--all":
        setMode("all");
        break;
      case "--staged":
        setMode("staged");
        break;
      case "--path":
        paths.push(valueAfter(index, "--path"));
        index++;
        break;
      case "--check":
        only.push(valueAfter(index, "--check"));
        index++;
        break;
      case "--no-baseline":
        options.ignoreBaselines = true;
        break;
      case "--shrink-baselines":
        options.shrinkBaselines = true;
        break;
      case "--list":
        for (const check of checks) console.log(`${check.id}\t${check.severity}\t${check.name}`);
        process.exit(0);
      case "--help":
      case "-h":
        process.stdout.write(USAGE);
        process.exit(0);
      default:
        if (arg.startsWith("-")) fail(`unknown option ${arg}`);
        paths.push(arg);
    }
  }

  if (paths.length > 0) {
    if (mode !== undefined) fail(`paths cannot be combined with --${mode}.`);
    mode = "path";
  }
  if (mode === undefined) fail("name --all, --staged or at least one path (see --help).");
  if (options.shrinkBaselines && options.ignoreBaselines) {
    fail("--shrink-baselines and --no-baseline contradict each other.");
  }
  return {
    ...options,
    mode,
    ...(paths.length > 0 ? { paths } : {}),
    ...(only.length > 0 ? { only } : {}),
  };
};

const main = (): void => {
  const options = parseArgs(process.argv.slice(2));
  let result;
  try {
    result = runValidation(options);
  } catch (error) {
    if (error instanceof InvalidTargetError) fail(error.message);
    throw error;
  }
  if (options.mode === "staged" && result.checksRun === 0) {
    console.log(
      result.filesListed === 0
        ? "Nothing is staged."
        : `No staged file is in scope of a check (${result.filesListed} staged).`,
    );
    process.exit(0);
  }
  printReport(result);
  process.exit(result.errors.length > 0 ? 1 : 0);
};

main();
