/**
 * Registry invariants. A check that silently stops detecting anything (a narrowed filter, an early
 * return) reports a clean run, and "All checks passed" cannot tell that apart from a check that
 * never ran; these properties keep the registry trustworthy as a whole.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { checks } from "../../src/checks/index";
import { parseFile } from "../../src/parser";

const CHECKS_DIR = join(import.meta.dirname, "../../src/checks");
const TESTS_DIR = join(import.meta.dirname, "checks");
const AGENTS = readFileSync(join(import.meta.dirname, "../../../../AGENTS.md"), "utf8");

const moduleIds = readdirSync(CHECKS_DIR)
  .filter((file) => file.endsWith(".ts") && file !== "index.ts")
  .map((file) => file.replace(/\.ts$/, ""));
const testedIds = readdirSync(TESTS_DIR)
  .filter((file) => file.endsWith(".test.ts"))
  .map((file) => file.replace(/\.test\.ts$/, ""));

/** Validators the contract names; `pnpm agents:check` refuses one that is not registered. */
const NAMED_IN_CONTRACT = [
  "hermes-server-only",
  "core-platform-free",
  "client-bundle-purity",
  "hardcoded-user-text",
  "translation-key-resolution",
  "locale-parity",
  "design-token-bypass",
  "banned-imports",
];

describe("check registry", () => {
  it("registers every validator AGENTS.md names", () => {
    const ids = new Set(checks.map((check) => check.id));
    expect(NAMED_IN_CONTRACT.filter((id) => !ids.has(id))).toEqual([]);
    const cited = [...AGENTS.matchAll(/`([a-z0-9]+(?:-[a-z0-9]+)+)` validator\b/g)].map(
      (m) => m[1],
    );
    expect(cited.filter((id) => id !== undefined && !ids.has(id))).toEqual([]);
  });

  it("has one kebab-case id per check, equal to its module file name", () => {
    const ids = checks.map((check) => check.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id))).toEqual([]);
    expect([...ids].sort()).toEqual([...moduleIds].sort());
  });

  it("gives every check a name, a severity and callable members", () => {
    const broken = checks.filter(
      (check) =>
        check.name.trim().length === 0 ||
        (check.severity !== "error" && check.severity !== "warning") ||
        typeof check.fileFilter !== "function" ||
        typeof check.check !== "function",
    );
    expect(broken.map((check) => check.id)).toEqual([]);
  });

  it("has no check whose filter accepts everything or nothing", () => {
    const nonSource = ["README.md", "pnpm-lock.yaml", ".gitignore", "docs/glossary.md"];
    expect(
      checks.filter((check) => nonSource.every((path) => check.fileFilter(path))).map((c) => c.id),
    ).toEqual([]);
    const candidates = [
      "apps/web/src/routes/_auth/bots/$botId.tsx",
      "apps/web/src/components/bot-face.css",
      "apps/native/components/sign-in.tsx",
      "apps/server/src/index.ts",
      "packages/core/src/chat.ts",
      "packages/core/src/chat.test.ts",
      "packages/i18n/src/locales/en/chat.ts",
      "packages/db/src/schema/auth.ts",
      "packages/hermes/src/connection.ts",
      "tooling/validate/src/checks/locale-parity.ts",
      "tooling/validate/tests/unit/runner.test.ts",
      "hermes-plugin/skills/guide/SKILL.md",
    ];
    expect(
      checks.filter((check) => !candidates.some((path) => check.fileFilter(path))).map((c) => c.id),
    ).toEqual([]);
  });

  it("never throws on an empty file it accepts", () => {
    const probes = [
      "apps/web/src/routes/_auth/index.tsx",
      "packages/core/src/chat.ts",
      "packages/i18n/src/locales/en/chat.ts",
      "packages/hermes/src/hub.ts",
      "tooling/validate/src/checks/locale-parity.ts",
    ];
    for (const check of checks) {
      for (const path of probes) {
        if (!check.fileFilter(path)) continue;
        expect(
          () =>
            check.check({
              filePath: `/repo/${path}`,
              relativePath: path,
              sourceFile: parseFile(`/repo/${path}`, ""),
              content: "",
              runFiles: [path],
              repoRoot: "/repo",
              mode: "all",
            }),
          `${check.id} threw on an empty ${path}`,
        ).not.toThrow();
      }
    }
  });

  it("has exactly one test file per registered check", () => {
    const ids = checks.map((check) => check.id);
    expect(ids.filter((id) => !testedIds.includes(id))).toEqual([]);
    expect(testedIds.filter((id) => !ids.includes(id))).toEqual([]);
  });
});
