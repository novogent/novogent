#!/usr/bin/env node
/**
 * PostToolUse(Edit|Write|MultiEdit) check: run the architecture validator over
 * the single file that was just written so a convention break is reported while
 * the change is still in context, not at the pre-commit gate.
 */
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { isEntryPoint, pass, readPayload, repositoryRoot } from "./hook-io.mjs";
import { toRepositoryRelative } from "./write-guard.mjs";

const ROOTS = ["apps/", "packages/", "tooling/"];
/** The one text outside them with a check of its own (`guide-length`). */
const GUIDE = "hermes-plugin/skills/guide/SKILL.md";
const MAX_LINES = 40;
export const VALIDATOR = "tooling/validate/src/cli.ts";

export const isValidationTarget = (path) =>
  path === GUIDE ||
  (typeof path === "string" &&
    !path.startsWith("../") &&
    // CSS carries token bypasses and a manifest carries forbidden dependencies, so both are checked too.
    (/\.(ts|tsx|mts|css)$/.test(path) || /(^|\/)package\.json$/.test(path)) &&
    !path.endsWith(".d.ts") &&
    ROOTS.some((root) => path.startsWith(root)));

// Built rather than written as a literal: a control character inside a regex
// literal is a lint error, and the validator colours its report.
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

/** Keep the blocking reason short enough to act on immediately. */
export const trimOutput = (output, maxLines = MAX_LINES) => {
  const lines = output.replace(ANSI, "").trimEnd().split("\n");
  if (lines.length <= maxLines) return lines.join("\n");
  return [...lines.slice(0, maxLines), `… ${lines.length - maxLines} more line(s)`].join("\n");
};

/** The workspace tsx binary when installed; null leaves the edit unchecked rather than downloading one. */
export const validatorCommand = (root, path) => {
  const local = join(root, "node_modules/.bin/tsx");
  if (!existsSync(local) || !existsSync(join(root, VALIDATOR))) return null;
  return { command: local, args: [VALIDATOR, "--path", path] };
};

const main = async () => {
  const payload = await readPayload();
  const root = repositoryRoot();
  const input = payload?.tool_input ?? {};
  const path = toRepositoryRelative(input.file_path ?? input.path, payload?.cwd, root);
  if (!isValidationTarget(path)) pass();

  const invocation = validatorCommand(root, path);
  // No validator yet (or no install): nothing to report for this edit.
  if (!invocation) pass();
  const result = spawnSync(invocation.command, invocation.args, {
    cwd: root,
    encoding: "utf8",
    timeout: 60_000,
  });
  // A validator that cannot run is a gap to report elsewhere, not a reason to
  // block the edit that just succeeded; exit 2 is its usage error.
  if (result.error || result.status === null || result.status === 0 || result.status === 2) pass();

  const findings = trimOutput(`${result.stdout ?? ""}${result.stderr ?? ""}`);
  process.stdout.write(
    `${JSON.stringify({
      systemMessage: `validate: findings in ${path}`,
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: `\`tsx ${VALIDATOR} --path ${path}\` reported findings:\n${findings}`,
      },
    })}\n`,
  );
  process.stderr.write(`Architecture validator findings in ${path}:\n${findings}\n`);
  process.exit(2);
};

if (isEntryPoint(import.meta.url)) await main();
