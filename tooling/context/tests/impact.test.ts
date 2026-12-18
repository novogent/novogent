import { describe, expect, it } from "vitest";

import { impactCommand } from "../src/commands";
import { extractFile } from "../src/index/ast";
import type { ContextIndex, FileRecord, UnitRecord } from "../src/index/types";
import { analyzeImpact, parseDiff, type Impact } from "../src/query/impact";
import { fixture } from "./fixtures/context-index";

const DURATION = "packages/demo/src/duration.ts";
const TIMING = "packages/demo/src/timing.ts";
const ROUTER = "packages/demo/src/router.ts";
const VIEW = "packages/demo/src/view.ts";
const TEST = "packages/demo/tests/timing.test.ts";
const HELPER = "packages/demo/tests/helpers.ts";

const SOURCES: Record<string, string> = {
  [DURATION]: `export type Ticks = { value: number };
export const toTicks = (seconds: number): number => Math.round(seconds * 100);

export const unrelated = 1;
`,
  [TIMING]: `import { toTicks } from "./duration";
export const delayOf = (seconds: number) => toTicks(seconds);
`,
  [ROUTER]: `import { delayOf } from "./timing";
export const handler = () => delayOf(1);
`,
  [VIEW]: `import type { Ticks } from "./duration";
export const show = (ticks: Ticks) => ticks.value;
`,
  [TEST]: `import { delayOf } from "../src/timing";
delayOf(2);
`,
  [HELPER]: `import { delayOf } from "../src/timing";
export const sampleDelay = () => delayOf(3);
`,
};

const RESOLVED: Record<string, string> = {
  "./duration": DURATION,
  "./timing": TIMING,
  "../src/timing": TIMING,
};

const unit: UnitRecord = {
  name: "@novogent/demo",
  dir: "packages/demo",
  kind: "package",
  exports: {},
  paths: {},
  scripts: { test: "heavy-lock vitest run" },
  dependencies: [],
  dependents: [],
  hasTests: true,
};

const buildIndex = (): ContextIndex => {
  const files: Record<string, FileRecord> = {};
  for (const [path, content] of Object.entries(SOURCES)) {
    const record: FileRecord = {
      ...extractFile(path, content),
      hash: path,
      unit: unit.name,
    };
    for (const entry of record.imports) entry.resolved = RESOLVED[entry.specifier];
    files[path] = record;
  }
  return { ...fixture.index, units: { [unit.name]: unit }, files };
};

const index = buildIndex();

describe("parseDiff", () => {
  it("reads new-side ranges and records a pure deletion at its position", () => {
    const diff = [
      "diff --git a/x.ts b/x.ts",
      "--- a/x.ts",
      "+++ b/x.ts",
      "@@ -2 +2 @@ one line",
      "@@ -10,3 +10,0 @@ deleted three",
      "@@ -20,0 +18,4 @@ added four",
      "diff --git a/gone.ts b/gone.ts",
      "--- a/gone.ts",
      "+++ /dev/null",
      "@@ -1,5 +0,0 @@",
    ].join("\n");
    expect(parseDiff(diff)).toEqual([
      {
        file: "x.ts",
        lines: [
          [2, 2],
          [10, 10],
          [18, 21],
        ],
      },
    ]);
  });
});

describe("analyzeImpact", () => {
  it("maps changed lines to the declaration that holds them", () => {
    const impact = analyzeImpact(index, [{ file: DURATION, lines: [[2, 2]] }]);
    expect(impact.changed).toEqual([{ file: DURATION, name: "toTicks" }]);
    expect(impact.outside).toEqual({});
  });

  it("follows callers transitively and stops at the depth", () => {
    const deep = analyzeImpact(index, [{ file: DURATION, lines: [[2, 2]] }]);
    expect(deep.direct.map((edge) => edge.caller.name)).toEqual(["delayOf"]);
    expect(deep.reached.map((entry) => `${entry.ref.name}@${entry.depth}`)).toEqual([
      "delayOf@1",
      "handler@2",
      "sampleDelay@2",
      "(module)@2",
    ]);
    const shallow = analyzeImpact(index, [{ file: DURATION, lines: [[2, 2]] }], {
      depth: 1,
    });
    expect(shallow.reached.map((entry) => entry.ref.name)).toEqual(["delayOf"]);
  });

  it("lists the tests that reach a change and the files that only use its types", () => {
    const code: Impact = analyzeImpact(index, [{ file: DURATION, lines: [[2, 2]] }]);
    expect(code.packages).toEqual([
      {
        name: "@novogent/demo",
        dir: "packages/demo",
        tests: ["tests/timing.test.ts"],
        runsFiles: true,
        typecheck: false,
      },
    ]);
    expect(code.typeImporters).toEqual([]);
    const type = analyzeImpact(index, [{ file: DURATION, lines: [[1, 1]] }]);
    expect(type.changed).toEqual([{ file: DURATION, name: "Ticks" }]);
    expect(type.typeImporters).toEqual([VIEW]);
  });

  it("treats a path as a whole-file change and ignores unindexed files", () => {
    const impact = analyzeImpact(index, [{ file: DURATION }, { file: "README.md" }]);
    expect(impact.changed.map((ref) => ref.name)).toEqual(["Ticks", "toTicks", "unrelated"]);
    expect(impact.unindexed).toEqual(["README.md"]);
  });

  it("renders the checks to run and reports an empty change as a miss", () => {
    const ctx = { ...fixture, index };
    const result = impactCommand(ctx, { kind: "paths", paths: [TIMING] }, {}, [{ file: TIMING }]);
    expect(result.ok).toBe(true);
    expect(result.text).toContain("pnpm --filter @novogent/demo test tests/timing.test.ts");
    expect(result.text).not.toContain("@novogent/demo check-types");
    const typed = {
      ...index,
      units: {
        ...index.units,
        "@novogent/demo": {
          ...unit,
          scripts: { ...unit.scripts, "check-types": "tsc --noEmit" },
        },
      },
    };
    expect(
      impactCommand({ ...fixture, index: typed }, { kind: "paths", paths: [TIMING] }, {}, [
        { file: TIMING },
      ]).text,
    ).toContain("pnpm --filter @novogent/demo check-types");
    expect(
      impactCommand(ctx, { kind: "staged" }, {}, [{ file: DURATION, lines: [[4, 4]] }]).text,
    ).toContain("@novogent/demo: no check-types script and no affected test file");
    expect(
      impactCommand(ctx, { kind: "staged" }, {}, [{ file: DURATION, lines: [[3, 3]] }]).ok,
    ).toBe(false);
  });
});
