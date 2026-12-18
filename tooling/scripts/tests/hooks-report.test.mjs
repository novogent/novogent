import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { parseSince, readRefusals, summarizeRefusals } from "../src/hooks-report.mjs";
import { recordRefusal, refusalLog, ruleOf } from "../src/hooks/hook-io.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repository = resolve(here, "../../..");
const report = join(repository, "tooling/scripts/src/hooks-report.mjs");
const gitGuard = join(repository, "tooling/scripts/src/hooks/git-guard.mjs");
const writeGuard = join(repository, "tooling/scripts/src/hooks/write-guard.mjs");

function root(t) {
  const directory = mkdtempSync(join(tmpdir(), "novogent-hook-telemetry-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

const hook = (script, payload, projectDir) =>
  spawnSync(process.execPath, [script], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir },
  });

test("reads the cited rule title out of a refusal reason", () => {
  assert.equal(ruleOf('git stash is forbidden (AGENTS.md "Never stash")'), "Never stash");
  assert.equal(ruleOf("plain refusal"), null);
  assert.equal(ruleOf(undefined), null);
});

test("records only refusals that belong to a session, and never throws", (t) => {
  const directory = root(t);
  assert.equal(recordRefusal({ hook: "git-guard", subject: "git stash" }, directory), false);
  assert.equal(existsSync(refusalLog(directory)), false);
  assert.equal(
    recordRefusal(
      {
        hook: "git-guard",
        session: "s1",
        rule: "Never stash",
        subject: "git stash",
      },
      directory,
    ),
    true,
  );
  const [entry] = readRefusals(directory);
  assert.equal(entry.session, "s1");
  assert.match(entry.at, /^\d{4}-\d{2}-\d{2}T/);
  // An unwritable root is swallowed: telemetry must not change a verdict.
  const blocked = join(directory, "not-a-directory");
  writeFileSync(blocked, "");
  assert.equal(recordRefusal({ hook: "x", session: "s2" }, blocked), false);
});

test("the git and write guards append a refusal for a session payload and stay silent without one", (t) => {
  const directory = root(t);
  const stash = hook(
    gitGuard,
    { session_id: "abc", cwd: directory, tool_input: { command: "git stash" } },
    directory,
  );
  assert.equal(stash.status, 2);
  const alias = hook(
    writeGuard,
    {
      session_id: "abc",
      cwd: directory,
      tool_input: { file_path: join(directory, "CLAUDE.md") },
    },
    directory,
  );
  assert.equal(alias.status, 2);
  const anonymous = hook(
    gitGuard,
    { cwd: directory, tool_input: { command: "git stash" } },
    directory,
  );
  assert.equal(anonymous.status, 2);

  const entries = readRefusals(directory);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].hook, "git-guard");
  assert.equal(entries[0].rule, "Never stash");
  assert.equal(entries[0].subject, "git stash");
  assert.equal(entries[1].hook, "write-guard");
  assert.equal(entries[1].rule, "Verify facts against their owners");
});

test("summarizes by rule and hook within a window and tolerates a torn line", (t) => {
  const directory = root(t);
  const path = refusalLog(directory);
  mkdirSync(dirname(path), { recursive: true });
  const now = Date.now();
  const at = (ms) => new Date(now - ms).toISOString();
  writeFileSync(
    path,
    [
      JSON.stringify({
        at: at(3 * 86_400_000),
        hook: "git-guard",
        rule: "Never stash",
        session: "a",
      }),
      JSON.stringify({
        at: at(60_000),
        hook: "git-guard",
        rule: "Never stash",
        session: "b",
      }),
      JSON.stringify({
        at: at(30_000),
        hook: "write-guard",
        rule: null,
        session: "b",
      }),
      '{"at": "2026-',
    ].join("\n"),
  );
  const all = summarizeRefusals(readRefusals(directory));
  assert.equal(all.total, 3);
  assert.equal(all.sessions, 2);
  assert.deepEqual(all.byRule, [
    ["Never stash", 2],
    ["(none)", 1],
  ]);
  const day = summarizeRefusals(readRefusals(directory), {
    since: parseSince("1d", now),
  });
  assert.equal(day.total, 2);
  assert.throws(() => parseSince("yesterday"), /--since expects/);

  const cli = spawnSync(process.execPath, [report, "--root", directory, "--since", "1d"], {
    encoding: "utf8",
  });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /^2 refusals across 1 sessions/);
  assert.match(cli.stdout, /1  Never stash/);
  assert.match(cli.stdout, /1  \(none\)/);
  const empty = spawnSync(process.execPath, [report, "--root", join(directory, "nowhere")], {
    encoding: "utf8",
  });
  assert.equal(empty.status, 0);
  assert.match(empty.stdout, /^0 refusals across 0 sessions/);
});
