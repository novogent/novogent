import { afterAll, describe, expect, it } from "vitest";

import { createWorkspace, removeWorkspace, writeFiles } from "./helpers/workspace";

// The decision catalog is written while the index runs, so readers must accept an empty one.
const root = createWorkspace({
  ".agents/README.md": `# Agent procedures

<!-- decision-catalog:start -->

| ID | Decision | Status | Area |
| --- | --- | --- | --- |

<!-- decision-catalog:end -->
`,
});
process.env.NOVOGENT_CTX_ROOT = root;

const { readAdrs, readPatterns, readReferences } = await import("../src/index/catalog");

afterAll(() => removeWorkspace(root));

describe("catalog readers", () => {
  it("answer with nothing for an empty catalog, no references and no patterns file", () => {
    expect(readReferences()).toEqual([]);
    expect(readAdrs([])).toEqual([]);
    expect(readPatterns()).toEqual({ patterns: [], issues: [] });
  });

  it("pick up a decision record and the references that link it once they appear", () => {
    writeFiles(root, {
      ".agents/skills/novogent/references/hermes.md": `# Hermes

## Decisions

- [ADR-001: Hermes first](../decisions/001-hermes-first.md), Accepted
`,
      ".agents/skills/novogent/decisions/001-hermes-first.md": `# ADR-001: Hermes first

> Status: Accepted
> Date: 2026-11-28
`,
      ".agents/skills/novogent/references/api.md": `# API

Constrained by [ADR-001](../decisions/001-hermes-first.md).
`,
    });
    const references = readReferences();
    expect(references.map((reference) => [reference.name, reference.owns])).toEqual([
      ["api", []],
      ["hermes", ["ADR-001"]],
    ]);
    expect(readAdrs(references)).toEqual([
      {
        id: "ADR-001",
        title: "Hermes first",
        status: "Accepted",
        file: ".agents/skills/novogent/decisions/001-hermes-first.md",
        owner: "hermes",
        references: ["hermes", "api"],
      },
    ]);
  });

  it("reports pattern structure problems without throwing", () => {
    writeFiles(root, {
      "tooling/context/patterns.yaml": `- id: Bad_Id
  applies: []
- id: ok
  title: ok
  applies: ["packages/**"]
  exemplar: { file: packages/a.ts }
- id: ok
  title: duplicate
  applies: ["packages/**"]
  exemplar: { file: packages/a.ts }
`,
    });
    const { issues } = readPatterns();
    expect(issues.map((issue) => `${issue.id}: ${issue.message}`)).toEqual([
      "Bad_Id: id must be kebab-case",
      "Bad_Id: title is required",
      "Bad_Id: exemplar.file is required",
      "Bad_Id: applies needs at least one glob",
      "ok: duplicate id",
    ]);
  });
});
