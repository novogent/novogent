import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const command = JSON.parse(readFileSync(join(repository, "package.json"), "utf8")).scripts[
  "agents:check"
];
const [runtime, script] = command.split(" ");

const headings = [
  "Authority and skills",
  "Before changing anything",
  "Execute within scope",
  "Critical platform constraints",
  "Shared state, commands and authorization",
  "Verification and completion",
  "Work records, continuity and reporting",
  "Maintaining this contract",
];
const title = (heading, index) => `${heading} rule ${index}`;

function contract(overrides = {}) {
  const lines = [
    "# Fixture contract",
    "",
    "## Important CLI commands",
    "",
    "| Purpose | Command |",
    "| --- | --- |",
    "| Install | `pnpm install` |",
    `| Check | \`pnpm ${overrides.command ?? "lint"}\` |`,
    "| Typecheck one package | `pnpm --filter <package> check-types` |",
    "| Run the gate | `pnpm run gate` |",
    "| Test the tooling | `pnpm --filter @fixture/tools test` |",
    "",
  ];
  for (const heading of headings) {
    lines.push(`## ${heading}`, "");
    for (let index = 1; index <= 2; index += 1)
      lines.push(`- **${title(heading, index)}.** Rule body.`);
    lines.push("");
  }
  return overrides.mutate ? overrides.mutate(lines).join("\n") : lines.join("\n");
}

function run(t, body, files = {}) {
  const root = mkdtempSync(join(tmpdir(), "novogent-agents-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "AGENTS.md"), `${body}\n`);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  writeFileSync(
    join(root, "package.json"),
    `${JSON.stringify({ name: "fixture", scripts: { lint: "oxlint", gate: "node gate.mjs" } }, null, 2)}\n`,
  );
  writeFileSync(join(root, "pnpm-workspace.yaml"), "packages:\n  - tools/*\n");
  mkdirSync(join(root, "tools/one"), { recursive: true });
  if (!files["tools/one/package.json"])
    writeFileSync(
      join(root, "tools/one/package.json"),
      JSON.stringify({
        name: "@fixture/tools",
        scripts: { test: "node --test", "check-types": "tsc" },
      }),
    );
  const result = spawnSync(runtime, [join(repository, script), "--json", "--root", root], {
    encoding: "utf8",
  });
  return { ...result, report: JSON.parse(result.stdout) };
}

test("accepts a contract whose rule titles are unique", (t) => {
  const { status, report } = run(t, contract());
  assert.equal(status, 0);
  assert.deepEqual(report.errors, []);
  assert.equal(report.summary.rules, 16);
});

test("rejects a duplicate title, including one in a table row", (t) => {
  const { status, report } = run(
    t,
    contract({
      mutate: (lines) =>
        lines.flatMap((line) =>
          line.startsWith(`- **${title("Maintaining this contract", 2)}`)
            ? [
                line,
                "",
                "| Action | Boundary |",
                "| --- | --- |",
                `| **${title("Maintaining this contract", 1)}** | Repeated. |`,
              ]
            : [line],
        ),
    }),
  );
  assert.equal(status, 1);
  assert.ok(
    report.errors.some((error) =>
      error.includes(`duplicate rule title "${title("Maintaining this contract", 1)}"`),
    ),
  );
});

test("rejects a rule list item without a bold title", (t) => {
  const { status, report } = run(
    t,
    contract({
      mutate: (lines) =>
        lines.map((line) =>
          line.startsWith(`- **${title("Critical platform constraints", 2)}`)
            ? "- Rule body with no title."
            : line,
        ),
    }),
  );
  assert.equal(status, 1);
  assert.ok(report.errors.some((error) => error.includes("carries no bold title")));
});

test("rejects a missing rule heading", (t) => {
  const { status, report } = run(
    t,
    contract({
      mutate: (lines) => lines.filter((line) => line !== "## Execute within scope"),
    }),
  );
  assert.equal(status, 1);
  assert.ok(report.errors.some((error) => error.includes("missing rule heading")));
});

test("rejects a CLI command with no root script", (t) => {
  const { status, report } = run(t, contract({ command: "not-a-script" }));
  assert.equal(status, 1);
  assert.ok(report.errors.some((error) => error.includes("`pnpm not-a-script` has no script")));
});

test("resolves pnpm run and filtered commands against the owning manifest", (t) => {
  const missingRun = run(t, contract({ command: "run absent" }));
  assert.equal(missingRun.status, 1);
  assert.ok(
    missingRun.report.errors.some((error) => error.includes("`pnpm absent` has no script")),
  );
  const filtered = run(
    t,
    contract({
      mutate: (lines) => [
        ...lines.slice(0, 8),
        "| Lint the tooling | `pnpm --filter @fixture/tools lint` |",
        "| Test a ghost | `pnpm --filter @fixture/ghost test` |",
        "| Build any package | `pnpm --filter <package> build` |",
        ...lines.slice(8),
      ],
    }),
  );
  assert.equal(filtered.status, 1);
  assert.deepEqual(
    filtered.report.errors.map((error) => error.replace(/^line \d+: /, "")),
    [
      "`pnpm --filter @fixture/tools lint` has no script in @fixture/tools",
      "`pnpm --filter @fixture/ghost` names no workspace package",
      "`pnpm --filter <package> build` names a script no workspace package defines",
    ],
  );
});

test("rejects a relative link whose target is missing", (t) => {
  const { status, report } = run(
    t,
    contract({
      mutate: (lines) => [...lines, "- **Linked.** See [nowhere](docs/absent.md)."],
    }),
  );
  assert.equal(status, 1);
  assert.ok(report.errors.some((error) => error.includes("docs/absent.md")));
});

test("resolves citations in skills, tooling and docs against current titles", (t) => {
  const known = title("Execute within scope", 1);
  const { status, report } = run(t, contract(), {
    ".agents/skills/x/SKILL.md": `Follow AGENTS.md "${known}" here.\n`,
    "tooling/scripts/src/hooks/guard.mjs": `block('AGENTS.md "${known}"');\n`,
    "docs/notes.md": 'Cites AGENTS.md "No such rule" by mistake.\n',
    "node_modules/dep/README.md": 'AGENTS.md "Ignored in dependencies"\n',
  });
  assert.equal(status, 1);
  assert.equal(report.summary.citations, 3);
  assert.deepEqual(report.errors, ['docs/notes.md:1: cites unknown rule "No such rule"']);
});

test("rejects a host-specific instruction alias anywhere in the tree", (t) => {
  const { status, report } = run(t, contract(), {
    "packages/db/CLAUDE.md": "shadowing instructions\n",
    "node_modules/dep/CLAUDE.md": "ignored\n",
  });
  assert.equal(status, 1);
  assert.deepEqual(report.errors, [
    "packages/db/CLAUDE.md: host-specific instruction alias; every harness reads AGENTS.md",
  ]);
});

test("rejects a rule that names a validator the registry does not hold", (t) => {
  const { status, report } = run(
    t,
    contract({
      mutate: (lines) => [
        ...lines,
        "The `hermes-server-only` validator refuses an import of the Hermes package in a client.",
      ],
    }),
    {
      "tooling/validate/src/checks/hermes-server-only.ts":
        'const CHECK_ID = "hermes-server-only";\nexport const check = { id: CHECK_ID };\n',
      "tooling/validate/src/checks/i18n/locale-parity.ts":
        'export const check = { id: "locale-parity" };\n',
      ".agents/skills/novogent/references/data.md":
        "The `gateway-ticket-scope` validator refuses a logged ticket.\nThe `locale-parity` validator refuses a one-language key.\n",
      "docs/work/tasks/old.md": "Deleted the `gateway-ticket-scope` validator.\n",
    },
  );
  assert.equal(status, 1);
  assert.equal(report.summary.validators, 3);
  assert.deepEqual(report.errors, [
    ".agents/skills/novogent/references/data.md:1: names the `gateway-ticket-scope` validator, which tooling/validate/src/checks does not register",
  ]);
});

test("rejects every named validator while the registry does not exist", (t) => {
  const { status, report } = run(
    t,
    contract({ mutate: (lines) => [...lines, "The `locale-parity` validator refuses it."] }),
  );
  assert.equal(status, 1);
  assert.deepEqual(report.errors, [
    `AGENTS.md:${contract().split("\n").length + 1}: names the \`locale-parity\` validator, but tooling/validate/src/checks does not exist`,
  ]);
});

test("the real contract passes every check", () => {
  const result = spawnSync(runtime, [join(repository, script), "--json"], {
    encoding: "utf8",
    cwd: repository,
  });
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.errors, []);
  assert.equal(result.status, 0);
  assert.ok(report.summary.rules > 80);
  assert.ok(report.summary.citations > 0);
});
