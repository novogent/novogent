import type { ValidationResult, Violation } from "./types";

// Colour only on a terminal: the edit hook and the pre-commit log read plain text.
const colour = process.stdout.isTTY === true && process.env.NO_COLOR === undefined;
const paint =
  (code: string) =>
  (text: string): string =>
    colour ? `\x1b[${code}m${text}\x1b[0m` : text;
const red = paint("31");
const yellow = paint("33");
const green = paint("32");
const dim = paint("2");
const bold = paint("1");
const cyan = paint("36");

const formatViolation = (violation: Violation): string => {
  const severity = violation.severity === "error" ? red("error") : yellow("warning");
  const location = dim(`${violation.file}:${violation.line}:${violation.column}`);
  const suggestion = violation.suggestion
    ? `\n    ${cyan("suggestion:")} ${violation.suggestion}`
    : "";
  return `  ${severity} ${location} ${violation.message} ${dim(`[${violation.checkId}]`)}${suggestion}`;
};

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

/** Print the report grouped by file, then a one-line summary. */
export const printReport = (result: ValidationResult): void => {
  const stats = dim(
    `(${plural(result.filesChecked, "file")}, ${plural(result.checksRun, "check run")}, ${result.durationMs}ms)`,
  );
  for (const written of result.baselinesWritten) console.log(`Lowered ${written}`);

  const all = [...result.errors, ...result.warnings];
  if (all.length === 0) {
    console.log(`${green(bold("All checks passed"))} ${stats}`);
    return;
  }

  const byFile = new Map<string, Violation[]>();
  for (const violation of all) {
    byFile.set(violation.file, [...(byFile.get(violation.file) ?? []), violation]);
  }
  console.log("");
  for (const [file, violations] of byFile) {
    console.log(bold(file));
    for (const violation of violations) console.log(formatViolation(violation));
    console.log("");
  }

  const parts: string[] = [];
  if (result.errors.length > 0) parts.push(red(bold(plural(result.errors.length, "error"))));
  if (result.warnings.length > 0) parts.push(yellow(plural(result.warnings.length, "warning")));
  console.log(`${bold("Summary:")} ${parts.join(", ")} ${stats}`);
  if (result.errors.length > 0) {
    console.log(red(bold("Validation failed.")) + " Fix the errors above and run it again.");
  }
};
