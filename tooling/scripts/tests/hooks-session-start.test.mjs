import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { REMINDER, markerPath } from "../src/hooks/session-start.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const script = resolve(here, "../src/hooks/session-start.mjs");
// The subcommands `pnpm ctx` serves (tooling/context).
const ctxCommands = new Set([
  "find",
  "unit",
  "table",
  "symbol",
  "consumers",
  "callers",
  "callees",
  "impact",
  "twins",
  "pattern",
  "adr",
  "recall",
  "remember",
  "check",
  "stats",
]);

test("the reminder names only knowledge-index commands that exist", () => {
  const named = REMINDER.join("\n")
    .matchAll(/`pnpm ctx ([a-z|]+)/g)
    .flatMap((match) => match[1].split("|"));
  const commands = [...named];
  assert.ok(commands.length >= 8);
  for (const command of commands) assert.ok(ctxCommands.has(command), command);
});

test("writes this session's marker and prints the reminder without failing", (t) => {
  const root = mkdtempSync(join(tmpdir(), "novogent-session-start-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const result = spawnSync(process.execPath, [script], {
    input: JSON.stringify({ hook_event_name: "SessionStart", session_id: "abc/1" }),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
    timeout: 15_000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Shared checkout: .* never stash/);
  assert.match(result.stdout, /\.dev\/hermes/);
  assert.ok(existsSync(markerPath(root, "abc/1")));
  assert.match(markerPath(root, "abc/1"), /claude-session-abc_1$/);
});
