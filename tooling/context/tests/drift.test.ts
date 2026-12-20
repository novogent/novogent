import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

import { file, index as baseIndex } from "./fixtures/context-index";
import { createWorkspace, removeWorkspace, writeFiles } from "./helpers/workspace";

const EXEMPLAR = "packages/widgets/src/router.ts";

const root = createWorkspace({
  [EXEMPLAR]: "export const widgetsRouter = {};\n",
  ".agents/skills/novogent/references/api.md": "# API\n",
  "tooling/context/patterns.yaml": `- id: two-paths
  title: two paths
  applies: ["packages/*/src/**"]
  exemplar: { file: ${EXEMPLAR}, symbol: widgetsRouter }
  companions:
    - "Bind packages/missing-one/src/a.ts and packages/missing-two/src/b.ts together"
  decisions: [ADR-010, ADR-099]
  reference: api
- id: gone-symbol
  title: symbol moved away
  applies: ["packages/*/src/**"]
  exemplar: { file: ${EXEMPLAR}, symbol: renamedRouter }
  reference: missing
`,
});
process.env.NOVOGENT_CTX_ROOT = root;

const { runCheck } = await import("../src/check");
const { readMemories, today, writeMemory, writeMemoryForced } = await import("../src/memory/store");
const { readReferences } = await import("../src/index/catalog");

afterAll(() => removeWorkspace(root));

const index = {
  ...baseIndex,
  files: {
    ...baseIndex.files,
    [EXEMPLAR]: file(EXEMPLAR, {
      exports: [{ name: "widgetsRouter", kind: "const" as const, line: 1, endLine: 1 }],
    }),
  },
  references: readReferences(),
};

describe("drift gate", () => {
  it("reports every missing companion path, unknown decision, symbol and reference", () => {
    const { errors } = runCheck(index);
    expect(errors).toEqual(
      expect.arrayContaining([
        "pattern two-paths: companion path missing packages/missing-one/src/a.ts",
        "pattern two-paths: companion path missing packages/missing-two/src/b.ts",
        "pattern two-paths: unknown decision ADR-099",
        expect.stringContaining(
          "gone-symbol: exemplar packages/widgets/src/router.ts#renamedRouter",
        ),
        "pattern gone-symbol: unknown reference missing",
      ]),
    );
    // ADR-010 is in the index and references/api.md exists, so neither is reported.
    expect(errors.some((error) => error.includes("ADR-010"))).toBe(false);
    expect(errors.some((error) => error.includes("unknown reference api"))).toBe(false);
  });

  it("refuses memory scopes that name an unknown package or a missing path", () => {
    expect(
      writeMemory({
        id: "unknown-scope",
        type: "trap",
        scope: ["@novogent/nowhere", "packages/nowhere/**"],
        title: "Unknown scope",
        fact: "A fact.",
        why: "Because.",
        apply: "Do it.",
      }).issues,
    ).toEqual([]);
    const { errors } = runCheck(index);
    expect(errors).toContain(
      "docs/memory/unknown-scope.md: scope names unknown package @novogent/nowhere",
    );
    expect(errors).toContain(
      "docs/memory/unknown-scope.md: scope path does not exist packages/nowhere",
    );
  });

  it("warns once an entry is older than the review window, never errors", () => {
    writeFiles(root, {
      "docs/memory/old-entry.md": `---
id: old-entry
type: trap
scope:
  - packages/widgets/**
created: 2026-01-01
verified: 2026-01-01
links: []
tags: []
---

# Old entry

Fact.

**Why:** w

**Apply:** a
`,
    });
    const { errors, warnings } = runCheck(index);
    expect(errors.some((error) => error.includes("old-entry"))).toBe(false);
    expect(warnings.some((warning) => warning.includes("old-entry.md: verified"))).toBe(true);
  });
});

describe("forced memory write", () => {
  it("keeps the created date of the entry it replaces and verifies it today", () => {
    const input = {
      id: "keep-created",
      type: "trap" as const,
      scope: ["packages/widgets/**"],
      title: "Keep created",
      fact: "First fact.",
      why: "Because.",
      apply: "Do it.",
    };
    expect(writeMemoryForced(input).issues).toEqual([]);
    const path = join(root, "docs/memory/keep-created.md");
    writeFileSync(
      path,
      readFileSync(path, "utf8")
        .replace(/created: .*/, "created: 2026-01-02")
        .replace(/verified: .*/, "verified: 2026-01-03"),
    );
    expect(writeMemoryForced({ ...input, fact: "Second fact." }).issues).toEqual([]);
    const entry = readMemories().entries.find((candidate) => candidate.id === "keep-created");
    expect(entry?.created).toBe("2026-01-02");
    expect(entry?.verified).toBe(today());
    expect(entry?.body).toContain("Second fact.");
  });

  it("refuses an existing id and a near-duplicate slug without force", () => {
    const input = {
      id: "gateway-session-cwd-absolute",
      type: "trap" as const,
      scope: ["packages/widgets/**"],
      title: "A",
      fact: "F.",
      why: "W.",
      apply: "A.",
    };
    expect(writeMemory(input).issues).toEqual([]);
    expect(writeMemory(input).issues[0]?.message).toContain("id already exists");
    expect(
      writeMemory({ ...input, id: "gateway-session-cwd-absolute-dir" }).issues[0]?.message,
    ).toContain("near-duplicate of gateway-session-cwd-absolute");
  });
});
