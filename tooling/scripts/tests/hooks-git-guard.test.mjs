import { deepStrictEqual, match, strictEqual } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { afterEach, describe, it } from "node:test";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { classifyCommand, greenMarker, segmentCommand } from "../src/hooks/git-guard.mjs";
import { SCHEMA_SOURCE } from "../src/hooks/migration-guard.mjs";
import { readWrites, writeMarker } from "../src/hooks/session-start.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const script = resolve(here, "../src/hooks/git-guard.mjs");
const root = resolve(here, "../../..");

/** Only these paths exist for the checkout/restore pathspec test. */
const exists = (candidate) => ["src/foo.ts", ".", "packages"].includes(candidate);

/** Only these files are tracked for the shell-rewrite tests. */
const TRACKED = new Set([
  "README.md",
  "packages/api/src/routers/connections.ts",
  ".agents/skills/novogent/references/hermes/gateway-methods.md",
]);
const tracked = (paths) => paths.filter((path) => TRACKED.has(path));

const GREEN = "a".repeat(40);
const RED = "b".repeat(40);
/** A repository whose `main` and HEAD resolve to a green commit and `feature` to an untested one. */
const repo = (refs = { HEAD: GREEN, main: GREEN, feature: RED, "v1.0": GREEN }) => ({
  inRepository: () => true,
  resolve: (rev) => refs[rev] ?? null,
  isGreen: (commit) => commit === GREEN,
});

// The suite runs from tooling/scripts under pnpm --filter, so the root-wide
// check rule needs the payload cwd the hook would receive.
const verdict = (command, options = {}) =>
  classifyCommand(command, {
    exists,
    cwd: root,
    root,
    repo: repo(),
    schemaChanges: () => ({ dirty: [], writes: new Set() }),
    tracked,
    ...options,
  });

const run = (payload, env = {}) =>
  spawnSync(process.execPath, [script], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    env: { ...process.env, ...env },
  });

const scratch = [];
afterEach(() => {
  for (const directory of scratch.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("segmentCommand", () => {
  it("splits on every shell operator and on command substitution", () => {
    deepStrictEqual(segmentCommand("cd x && git stash ; echo $(git clean -fd)"), [
      "cd x",
      "git stash",
      "echo",
      "git clean -fd",
    ]);
  });
});

describe("classifyCommand blocks shared-state destruction", () => {
  for (const command of [
    "git stash",
    "git stash push -- packages/x",
    "git stash pop",
    "git reset --hard origin/main",
    "git reset --merge",
    "git reset",
    "git reset -q",
    "git reset --soft HEAD~1",
    "git reset HEAD~1",
    "git reset -- src/foo.ts",
    "git rm -rq packages/x && git reset -q",
    "git clean -fd",
    "git restore src/foo.ts",
    "git restore --staged --worktree src/foo.ts",
    "git checkout -- src/foo.ts",
    "git checkout src/foo.ts",
    "git checkout HEAD src/foo.ts",
    "git checkout -f main",
    "git switch --discard-changes main",
    "git commit --amend --no-edit",
    "git commit -m 'x' --no-verify",
    "git commit -n -m 'x'",
    "git -c core.hooksPath=/dev/null commit -m x",
    "HUSKY=0 git commit -m x",
    "export HUSKY=0",
    "git rebase -i main",
    "git filter-branch --tree-filter x HEAD",
    "git add -A",
    "git add .",
    "git add --all",
    "git add -u",
    "rm -rf .git",
    "rm -rf node_modules",
    "rm -rf packages/",
    "rm -rf apps",
    "rm -rf .agents",
    "rm -rf .",
    "rm -rf ~",
    "cd packages && rm -rf ../tooling",
    "rm -rf .cache/heavy-check.lock",
    "rm -rf *",
    "cd packages/db && rm -rf *",
    "cd packages/db && git stash",
    "echo hi | git clean -fd",
  ])
    it(`blocks: ${command}`, () => {
      strictEqual(verdict(command).blocked, true);
      match(verdict(command).reason, /AGENTS\.md "[^"]+"/);
    });
});

describe("classifyCommand pushes only a green commit", () => {
  for (const command of [
    "git push",
    "git push origin",
    "git push origin main",
    "git push -u origin main",
    "git push origin HEAD:main",
    "git push origin HEAD",
    "git push --follow-tags origin main",
    "git push origin v1.0",
    "git push origin :old-branch",
    "git push --delete origin old-branch",
    "git push --dry-run origin feature",
  ])
    it(`allows: ${command}`, () => strictEqual(verdict(command).blocked, false));

  for (const command of [
    "git push origin feature",
    "git push origin feature:main",
    "git push origin missing-branch",
  ])
    it(`blocks an untested or unknown commit: ${command}`, () => {
      const result = verdict(command);
      strictEqual(result.blocked, true);
      match(result.reason, /AGENTS\.md "Push a green main only"/);
    });

  it("blocks a bare push while HEAD has no green run", () => {
    const result = verdict("git push", { repo: repo({ HEAD: RED, main: RED }) });
    strictEqual(result.blocked, true);
    match(result.reason, /pnpm run ci/);
  });

  for (const command of [
    "git push --force",
    "git push -f origin main",
    "git push --force-with-lease",
    "git push origin +main",
    "git push origin :main",
    "git push --delete origin main",
  ])
    it(`blocks a history rewrite: ${command}`, () => {
      const result = verdict(command);
      strictEqual(result.blocked, true);
      match(result.reason, /AGENTS\.md "Never discard shared work"/);
    });

  for (const command of ["git push --all origin", "git push --mirror origin", "git push --tags"])
    it(`blocks refs it cannot verify: ${command}`, () =>
      match(verdict(command).reason, /Push a green main only/));

  it("applies only the force rules to a push from another repository", () => {
    const outside = { ...repo(), inRepository: () => false };
    strictEqual(verdict("git push origin feature", { repo: outside }).blocked, false);
    strictEqual(verdict("git push --force", { repo: outside }).blocked, true);
  });

  it("reads the green marker ci.mjs writes, in a real repository", () => {
    const directory = mkdtempSync(join(tmpdir(), "novogent-push-"));
    scratch.push(directory);
    const git = (...args) => spawnSync("git", args, { cwd: directory, encoding: "utf8" });
    git("init", "-q", "-b", "main");
    git(
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.invalid",
      "commit",
      "-q",
      "--allow-empty",
      "-m",
      "init",
    );
    const head = git("rev-parse", "HEAD").stdout.trim();
    const options = { exists, cwd: directory, root: directory };
    strictEqual(classifyCommand("git push origin main", options).blocked, true);
    mkdirSync(dirname(greenMarker(directory, head)), { recursive: true });
    writeFileSync(greenMarker(directory, head), JSON.stringify({ commit: head, status: "green" }));
    strictEqual(classifyCommand("git push origin main", options).blocked, false);
    strictEqual(classifyCommand("git push", options).blocked, false);
  });
});

describe("classifyCommand blocks root-wide checks, not scoped ones or the gate", () => {
  for (const command of [
    "pnpm test",
    "pnpm run test",
    "pnpm check-types",
    "pnpm run check-types",
    "pnpm build",
    "pnpm run build",
    "pnpm -r test",
    "npm test",
    "turbo run test",
    "turbo check-types",
    "turbo run check-types test build",
    "pnpm exec turbo run build",
    "pnpm turbo run test",
    "npx turbo run check-types",
    "cd packages/db && cd ../.. && pnpm test",
  ])
    it(`blocks: ${command}`, () => {
      const result = verdict(command);
      strictEqual(result.blocked, true);
      match(result.reason, /AGENTS\.md "One heavy check at a time"/);
    });

  for (const command of [
    "pnpm run ci",
    "pnpm run ci --from turbo",
    "pnpm --filter @novogent/scripts test",
    "pnpm --filter=@novogent/db check-types",
    "pnpm -F web build",
    "turbo run build --filter=web",
    "turbo run test -F @novogent/core",
    "turbo run dev",
    "pnpm test:projects",
    "pnpm exec oxfmt --check x.ts",
    "pnpm ctx stats",
    "cd packages/db && pnpm check-types",
    "cd packages/db && pnpm check-types && cd .. && pnpm --filter x test",
  ])
    it(`allows: ${command}`, () => strictEqual(verdict(command).blocked, false));
});

describe("classifyCommand blocks test and typecheck runs that skip the heavy-check lock", () => {
  for (const command of [
    "vitest run",
    "cd tooling/context && pnpm exec vitest run tests/query.test.ts",
    "pnpm --filter @novogent/db exec tsc --noEmit",
    "npx tsc -p tsconfig.json",
    "pnpm vitest",
    "CI=1 vitest run",
    "node_modules/.bin/tsc -b",
  ])
    it(`blocks: ${command}`, () => {
      const result = verdict(command);
      strictEqual(result.blocked, true);
      match(result.reason, /heavy-check lock/);
    });
  for (const command of [
    "pnpm --filter @novogent/context test tests/query.test.ts",
    "pnpm --filter @novogent/db check-types",
    "pnpm exec tsc --version",
    "heavy-lock vitest run",
    "rg vitest packages",
  ])
    it(`allows: ${command}`, () => strictEqual(verdict(command).blocked, false));
});

describe("classifyCommand ignores heredoc bodies and quoted text", () => {
  it("allows a blocked phrase inside a heredoc body", () =>
    strictEqual(
      verdict("cat > notes.md <<'EOF'\ngit reset --hard\ngit stash\nEOF").blocked,
      false,
    ));
  it("still blocks a command after the heredoc ends", () =>
    strictEqual(verdict("cat > notes.md <<EOF\nhello\nEOF\ngit stash").blocked, true));
  it("allows a commit message that names HUSKY=0", () =>
    strictEqual(verdict('git commit -m "docs: HUSKY=0 skips hooks"').blocked, false));
});

describe("classifyCommand refuses a tracked file rewritten from the shell", () => {
  // Two edits an agent made this way, which no file tool recorded.
  const inlinePython = `python3 - <<'EOF'
import re,io
p='packages/api/src/routers/connections.ts'
s=open(p).read()
s=s.replace('''  type CatalogConnection,
''','')
open(p,'w').write(s)
EOF
grep -n CatalogConnection packages/api/src/routers/connections.ts`;
  const inlinePathlib = `cd ${root} && python3 - <<'EOF'
import re,pathlib
p=pathlib.Path('.agents/skills/novogent/references/hermes/gateway-methods.md')
s=p.read_text()
assert s.count("a")==1
p.write_text(s.replace("a","b"))
EOF`;

  it("refuses an inline interpreter script that writes a tracked file", () => {
    for (const command of [
      inlinePython,
      inlinePathlib,
      `node -e "require('fs').writeFileSync('README.md', 'x')"`,
    ]) {
      const result = verdict(command);
      strictEqual(result.blocked, true, command);
      match(result.reason, /AGENTS\.md "Keep edits attributable to the request"/);
      match(result.reason, /Edit, or Write/);
    }
  });

  it("refuses an in-place stream edit, a redirect and tee into a tracked file", () => {
    for (const command of [
      `sed -i '' "s/a/b/" packages/api/src/routers/connections.ts`,
      `perl -pi -e 's/a/b/' README.md`,
      "echo hi >> README.md",
      "printf x >README.md",
      "echo hi | tee -a README.md",
    ])
      strictEqual(verdict(command).blocked, true, command);
  });

  it("allows reading a tracked file, and writing one git does not track", () => {
    for (const command of [
      `python3 - <<'EOF'\nprint(open('README.md').read())\nEOF`,
      "sed -n 1,5p packages/api/src/routers/connections.ts",
      `S=/tmp/scratch; sed -i '' 's#a#b#' $S/remove-keys.ts`,
      "pnpm smoke connections > /tmp/smoke.log 2>&1",
      "cat > notes.md <<'EOF'\nhello\nEOF",
      `python3 - <<'EOF'\nopen('/tmp/out.txt','w').write('x')\nEOF`,
      `grep -c x <<< "README.md"\ngit status --short`,
    ])
      strictEqual(verdict(command).blocked, false, command);
  });
});

describe("classifyCommand allows read-only and recovery commands", () => {
  for (const command of [
    "git status --short",
    "git diff -- packages/db",
    "git log --oneline -5",
    "git show HEAD",
    "git stash list",
    "git stash show",
    "git branch -a",
    "git fetch origin",
    "git restore --staged src/foo.ts",
    "git checkout -b feature/hooks",
    "git checkout feature/hooks",
    "git switch main",
    "git rebase --abort",
    "git add packages/db/src/index.ts",
    "git revert abc123",
    "rm -f /tmp/scratch.txt",
    "rm -rf /tmp/scratch",
    "rm -rf apps/web/dist",
    "rm -rf .cache/ci",
    "cd /tmp/scratch && rm -rf *",
  ])
    it(`allows: ${command}`, () => strictEqual(verdict(command).blocked, false));
});

const FOREIGN_SCHEMA = "packages/db/src/schema/goals.ts";
const OWN_SCHEMA = "packages/db/src/schema/budgets.ts";

const generateVerdict = (command, dirty, writes = []) =>
  verdict(command, { schemaChanges: () => ({ dirty, writes: new Set(writes) }) });

describe("classifyCommand refuses a generate that would take another session's schema change", () => {
  for (const command of [
    "pnpm db:generate",
    "pnpm run db:generate",
    "cd packages/db && pnpm db:generate",
    "pnpm --filter @novogent/db db:generate",
    "turbo run db:generate -F @novogent/db",
    "pnpm --filter @novogent/db exec drizzle-kit generate --name goals",
    "cd packages/db && drizzle-kit generate",
  ])
    it(`blocks: ${command}`, () => {
      const result = generateVerdict(command, [FOREIGN_SCHEMA, OWN_SCHEMA], [OWN_SCHEMA]);
      strictEqual(result.blocked, true);
      match(result.reason, /goals\.ts/);
      match(result.reason, /Keep edits attributable to the request/);
    });

  it("allows a generate whose every dirty schema file this session wrote", () =>
    strictEqual(generateVerdict("pnpm db:generate", [OWN_SCHEMA], [OWN_SCHEMA]).blocked, false));

  it("allows a generate with no dirty schema file", () =>
    strictEqual(generateVerdict("pnpm db:generate", []).blocked, false));

  it("counts the better-auth schema an auth:generate earlier in the same command writes", () => {
    const auth = "packages/db/src/schema/auth.ts";
    strictEqual(generateVerdict("pnpm db:generate", [auth]).blocked, true);
    strictEqual(generateVerdict("pnpm auth:generate && pnpm db:generate", [auth]).blocked, false);
  });

  it("does not read the checkout for a command that only names the script", () =>
    strictEqual(
      classifyCommand("grep -n db:generate packages/db/package.json", {
        exists,
        cwd: root,
        root,
        schemaChanges: () => {
          throw new Error("a grep is not a generate");
        },
      }).blocked,
      false,
    ));
});

describe("classifyCommand refuses removing generated migration files by hand", () => {
  for (const command of [
    "rm -rf packages/db/src/migrations/20261128120000_goals",
    "cd packages/db && rm src/migrations/20261128120000_goals/snapshot.json",
    "git rm -r packages/db/src/migrations/20261128120000_goals",
    "mv packages/db/src/migrations/20261128120000_goals /tmp/",
    "unlink packages/db/src/migrations/20261128120000_goals/migration.sql",
  ])
    it(`blocks: ${command}`, () => {
      const result = verdict(command);
      strictEqual(result.blocked, true);
      match(result.reason, /db:generate/);
      match(result.reason, /Generate through the owning tool/);
    });

  it("allows removing a file outside the migrations folder", () =>
    strictEqual(verdict("rm packages/db/src/old.ts").blocked, false));
});

describe("SCHEMA_SOURCE", () => {
  it("matches the schema sources drizzle.config.ts reads, and nothing else", () => {
    for (const path of [
      FOREIGN_SCHEMA,
      "packages/db/src/schema/index.ts",
      "packages/db/src/schema/auth.ts",
    ])
      strictEqual(SCHEMA_SOURCE.test(path), true, path);
    for (const path of [
      "packages/api/src/schemas/bots.ts",
      "packages/db/src/migrations/x/migration.sql",
      "tooling/validate/src/schema/x.ts",
    ])
      strictEqual(SCHEMA_SOURCE.test(path), false, path);
  });
});

describe("git-guard CLI", () => {
  it("exits 2 with a reason on stderr for a blocked command", () => {
    const result = run({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: "git stash" },
    });
    strictEqual(result.status, 2);
    match(result.stderr, /git stash/);
  });

  it("exits 0 for an allowed command", () => {
    const result = run({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: "git status --short" },
    });
    strictEqual(result.status, 0);
    strictEqual(result.stderr, "");
  });

  it("exits 0 on an unparsable payload rather than blocking the session", () => {
    const result = spawnSync(process.execPath, [script], { input: "not json", encoding: "utf8" });
    strictEqual(result.status, 0);
  });

  it("resolves checkout pathspecs against the payload cwd", () => {
    const result = run({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      cwd: join(here, "../src/hooks"),
      tool_input: { command: "git checkout git-guard.mjs" },
    });
    strictEqual(result.status, 2);
  });

  it("records the better-auth schema in the session ledger when it lets auth:generate run", () => {
    const directory = mkdtempSync(join(tmpdir(), "novogent-ledger-"));
    scratch.push(directory);
    writeMarker(directory, "s1");
    const result = run(
      { session_id: "s1", cwd: directory, tool_input: { command: "pnpm auth:generate" } },
      { CLAUDE_PROJECT_DIR: directory },
    );
    strictEqual(result.status, 0, result.stderr);
    deepStrictEqual([...readWrites(directory, "s1")], ["packages/db/src/schema/auth.ts"]);
  });
});
