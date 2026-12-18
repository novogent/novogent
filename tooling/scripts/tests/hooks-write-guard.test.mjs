import { match, notStrictEqual, strictEqual } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { afterEach, describe, it } from "node:test";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ruleOf } from "../src/hooks/hook-io.mjs";
import {
  classifyHostMemory,
  classifyPath,
  classifyToolInput,
  isVarlockOutput,
} from "../src/hooks/write-guard.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const script = resolve(here, "../src/hooks/write-guard.mjs");

const scratch = [];
afterEach(() => {
  for (const directory of scratch.splice(0)) rmSync(directory, { recursive: true, force: true });
});

/** A repository fixture with two varlock schemas, so no rule reads the shared checkout. */
const fixture = () => {
  const root = mkdtempSync(join(tmpdir(), "novogent-write-guard-"));
  scratch.push(root);
  const put = (path, text) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put(
    "apps/server/.env.schema",
    "# @defaultRequired=true\n# @generateTsTypes(path=./src/env.ts, exposeEnv=local)\n# ---\nDATABASE_URL=\n",
  );
  put("packages/db/.env.schema", "# @generateTsTypes(path=./src/generated/env.ts)\n# ---\n");
  put("apps/web/.env.schema", "# no generated module declared\n");
  return root;
};

const run = (payload, root) =>
  spawnSync(process.execPath, [script], {
    input: JSON.stringify(payload),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: root },
  });

describe("classifyPath blocks tool-owned artifacts", () => {
  for (const [path, owner] of [
    ["apps/web/src/routeTree.gen.ts", /TanStack Router/],
    ["packages/db/src/migrations/20261128120000_goals/migration.sql", /db:generate/],
    ["packages/db/src/migrations/20261128120000_goals/snapshot.json", /db:generate/],
    ["packages/db/src/schema/auth.ts", /auth:generate/],
    ["pnpm-lock.yaml", /package manager/],
    ["docs/memory/dev-hermes-fake-model.md", /ctx remember/],
    [".env", /credentials/],
    ["apps/server/.env", /credentials/],
    ["apps/web/.env.local", /credentials/],
    [".mcp.json", /MCP server configuration/],
  ])
    it(`blocks ${path}`, () => {
      const result = classifyPath(path);
      strictEqual(result.blocked, true);
      match(result.reason, owner);
      // hooks:report counts refusals by the cited rule; an uncited one is invisible there.
      notStrictEqual(ruleOf(result.reason), null);
    });
});

describe("classifyPath allows ordinary sources", () => {
  for (const path of [
    "docs/memory/README.md",
    "apps/server/.env.schema",
    ".env.schema",
    "packages/db/src/schema/index.ts",
    "packages/db/src/schema/goals.ts",
    "apps/web/src/routes/_auth/index.tsx",
    "tooling/scripts/src/hooks/write-guard.mjs",
    "apps/server/src/env.server.ts",
    "docs/README.md",
  ])
    it(`allows ${path}`, () => strictEqual(classifyPath(path).blocked, false));
});

describe("varlock environment modules", () => {
  it("blocks exactly the modules each .env.schema declares", () => {
    const root = fixture();
    strictEqual(isVarlockOutput("apps/server/src/env.ts", root), true);
    strictEqual(isVarlockOutput("packages/db/src/generated/env.ts", root), true);
    strictEqual(isVarlockOutput("packages/db/src/env.ts", root), false);
    strictEqual(isVarlockOutput("apps/web/src/env.ts", root), false);
    strictEqual(isVarlockOutput("apps/server/src/env.server.ts", root), false);
    const result = classifyPath("apps/server/src/env.ts", root);
    strictEqual(result.blocked, true);
    match(result.reason, /pnpm env:generate/);
    strictEqual(ruleOf(result.reason), "Generate through the owning tool");
  });

  it("refuses the real checkout's varlock modules", () => {
    const repository = resolve(here, "../../..");
    for (const path of [
      "apps/web/src/env.ts",
      "apps/server/src/env.ts",
      "apps/native/src/env.ts",
      "packages/db/src/env.ts",
    ])
      strictEqual(classifyPath(path, repository).blocked, true, path);
  });
});

describe("classifyToolInput", () => {
  it("normalises a cwd-relative path to repository-relative", () => {
    const root = fixture();
    const result = classifyToolInput(
      {
        cwd: join(root, "packages/db"),
        tool_input: { file_path: "src/migrations/x/migration.sql" },
      },
      root,
    );
    strictEqual(result.blocked, true);
    match(result.reason, /packages\/db\/src\/migrations\/x\/migration\.sql/);
  });

  it("reads notebook_path for NotebookEdit", () => {
    const root = fixture();
    strictEqual(
      classifyToolInput({ tool_input: { notebook_path: join(root, "docs/memory/trap.md") } }, root)
        .blocked,
      true,
    );
  });

  it("ignores targets outside the repository", () => {
    const root = fixture();
    strictEqual(
      classifyToolInput({ tool_input: { file_path: "/tmp/scratch/.env" } }, root).blocked,
      false,
    );
  });
});

describe("write-guard CLI", () => {
  it("exits 2 for a varlock module", () => {
    const root = fixture();
    const result = run(
      {
        hook_event_name: "PreToolUse",
        tool_name: "Write",
        tool_input: { file_path: join(root, "apps/server/src/env.ts") },
      },
      root,
    );
    strictEqual(result.status, 2);
    match(result.stderr, /varlock/);
  });

  it("exits 0 for an ordinary source file", () => {
    const root = fixture();
    const result = run(
      {
        hook_event_name: "PreToolUse",
        tool_name: "Edit",
        tool_input: { file_path: join(root, "packages/db/src/schema/goals.ts") },
      },
      root,
    );
    strictEqual(result.status, 0);
  });
});

describe("classifyHostMemory refuses project knowledge in a host memory", () => {
  const directory = "/home/agent/.claude/projects/-home-agent-novogent/memory";
  // The shape Claude Code writes for a memory entry.
  const entry = (type) =>
    `---\nname: dev-hermes-uses-the-fake-model\ndescription: "the development Hermes always runs on the fake model"\nmetadata:\n  type: ${type}\n---\n\nThe development Hermes always runs on the fake model on 127.0.0.1:5734.\n`;

  for (const type of ["feedback", "project", "reference"])
    it(`blocks writing a ${type} entry`, () => {
      const result = classifyToolInput(
        { tool_input: { file_path: `${directory}/dev-hermes.md`, content: entry(type) } },
        fixture(),
      );
      strictEqual(result.blocked, true);
      match(result.reason, /ctx remember/);
      strictEqual(ruleOf(result.reason), "Project knowledge lives in the repository");
    });

  it("blocks an edit that sets a project type", () => {
    const result = classifyHostMemory(`${directory}/fact.md`, {
      old_string: "type: user",
      new_string: "type: project",
    });
    strictEqual(result.blocked, true);
  });

  it("blocks an edit to an existing feedback entry", () => {
    const home = mkdtempSync(join(tmpdir(), "host-memory-"));
    scratch.push(home);
    const memory = join(home, ".claude/projects/-repo/memory");
    mkdirSync(memory, { recursive: true });
    const file = join(memory, "rule.md");
    writeFileSync(file, entry("feedback"));
    strictEqual(
      classifyHostMemory(file, { old_string: "always", new_string: "only" }).blocked,
      true,
    );
  });

  it("allows a user entry and the index", () => {
    strictEqual(
      classifyHostMemory(`${directory}/role.md`, { content: entry("user") }).blocked,
      false,
    );
    strictEqual(
      classifyHostMemory(`${directory}/MEMORY.md`, {
        content: "- [Rule](rule.md) - type: feedback\n",
      }).blocked,
      false,
    );
  });

  it("allows a project-typed file outside a memory directory", () =>
    strictEqual(
      classifyHostMemory("/home/agent/notes/fact.md", { content: entry("project") }).blocked,
      false,
    ));

  it("exits 2 through the CLI", () => {
    const result = run(
      {
        hook_event_name: "PreToolUse",
        tool_name: "Write",
        tool_input: { file_path: `${directory}/dev-hermes.md`, content: entry("feedback") },
      },
      fixture(),
    );
    strictEqual(result.status, 2);
    match(result.stderr, /Project knowledge lives in the repository/);
  });
});

describe("classifyPath refuses host-specific instruction aliases", () => {
  for (const path of [
    "CLAUDE.md",
    "GEMINI.md",
    "CLAUDE.local.md",
    "packages/db/CLAUDE.md",
    ".claude/CLAUDE.md",
  ])
    it(`blocks ${path}`, () => {
      const result = classifyPath(path);
      strictEqual(result.blocked, true);
      match(result.reason, /AGENTS\.md "Verify facts against their owners"/);
    });
  for (const path of ["AGENTS.md", "tooling/scripts/AGENTS.md", "docs/CLAUDE-notes.md"])
    it(`allows ${path}`, () => strictEqual(classifyPath(path).blocked, false));
});
