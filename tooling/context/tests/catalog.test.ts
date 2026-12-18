import { afterAll, describe, expect, it } from "vitest";

import { createWorkspace, removeWorkspace, writeFiles } from "./helpers/workspace";

// The decision catalog is written while the index runs, so readers must accept an empty one.
const root = createWorkspace({
  ".agents/README.md": `# Agent procedures

<!-- decision-catalog:start -->

| ID | Decision | Status | Owner |
| --- | --- | --- | --- |

<!-- decision-catalog:end -->
`,
});
process.env.NOVOGENT_CTX_ROOT = root;

const { readAdrs, readPatterns, readSkills } = await import("../src/index/catalog");

afterAll(() => removeWorkspace(root));

describe("catalog readers", () => {
  it("answer with nothing for an empty catalog, no skills and no patterns file", () => {
    expect(readSkills()).toEqual([]);
    expect(readAdrs([])).toEqual([]);
    expect(readPatterns()).toEqual({ patterns: [], issues: [] });
  });

  it("pick up a decision record and the skills that link it once they appear", () => {
    writeFiles(root, {
      ".agents/skills/ng-hermes/SKILL.md": `---
name: ng-hermes
description: Hermes fixture.
---

## Decisions

- [ADR-001: Hermes first](decisions/001-hermes-first.md), Accepted
`,
      ".agents/skills/ng-hermes/decisions/001-hermes-first.md": `# ADR-001: Hermes first

> Status: Accepted
> Date: 2026-11-28
`,
      ".agents/skills/ng-web-ui/SKILL.md": `---
name: ng-web-ui
description: Web fixture.
---

Constrained by [ADR-001](../ng-hermes/decisions/001-hermes-first.md).
`,
    });
    const skills = readSkills();
    expect(skills.map((skill) => skill.name)).toEqual(["ng-hermes", "ng-web-ui"]);
    expect(readAdrs(skills)).toEqual([
      {
        id: "ADR-001",
        title: "Hermes first",
        status: "Accepted",
        file: ".agents/skills/ng-hermes/decisions/001-hermes-first.md",
        owner: "ng-hermes",
        skills: ["ng-hermes", "ng-web-ui"],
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
