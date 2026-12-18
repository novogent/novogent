import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Violation } from "./types";

export const BASELINE_DIR = "tooling/validate/baselines";

export const baselinePath = (checkId: string): string => `${BASELINE_DIR}/${checkId}.json`;

export type Baseline = Record<string, number>;

export class BaselineError extends Error {}

/** Read a check's baseline; a missing file means no exceptions. */
export const readBaseline = (repoRoot: string, checkId: string): Baseline => {
  let raw: string;
  try {
    raw = readFileSync(join(repoRoot, baselinePath(checkId)), "utf8");
  } catch {
    return {};
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new BaselineError(`${baselinePath(checkId)} is not valid JSON: ${String(error)}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new BaselineError(`${baselinePath(checkId)} must be an object of path to count.`);
  }
  const entries: Baseline = {};
  for (const [file, count] of Object.entries(parsed)) {
    if (typeof count !== "number" || !Number.isInteger(count) || count < 1) {
      throw new BaselineError(
        `${baselinePath(checkId)}: "${file}" must map to a positive integer count.`,
      );
    }
    entries[file] = count;
  }
  return entries;
};

/** Write entries sorted by path, so a shrink produces a minimal diff. */
export const writeBaseline = (repoRoot: string, checkId: string, entries: Baseline): void => {
  const sorted = Object.fromEntries(
    Object.entries(entries)
      .filter(([, count]) => count > 0)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  writeFileSync(join(repoRoot, baselinePath(checkId)), `${JSON.stringify(sorted, null, 2)}\n`);
};

/**
 * Apply one file's baseline entry to the violations a check reported for it. At the entry the
 * file passes; above it every violation is reported; below it one error asks for the entry to be
 * lowered, which is what keeps the baseline shrinking.
 */
export const applyBaseline = (
  checkId: string,
  relativePath: string,
  violations: Violation[],
  allowed: number,
): Violation[] => {
  const count = violations.length;
  if (count === allowed) return [];
  if (count > allowed) {
    if (allowed === 0) return violations;
    return violations.map((violation) => ({
      ...violation,
      message: `${violation.message} (${count} in this file, baseline ${allowed})`,
    }));
  }
  return [
    {
      checkId,
      severity: "error",
      file: relativePath,
      line: 1,
      column: 1,
      message: `${checkId} findings fell to ${count} (baseline ${allowed}).`,
      suggestion: `Lower "${relativePath}" to ${count} in ${baselinePath(checkId)}${
        count === 0 ? ", or remove the entry" : ""
      } so the baseline only shrinks; \`pnpm validate --shrink-baselines\` does it for every file.`,
    },
  ];
};
