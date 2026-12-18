import { describe, expect, it } from "vitest";

import { tsconfigTestCoverage } from "../../../src/checks/tsconfig-test-coverage";
import { filterAccepts, messages, runCheckInTree, withTree } from "../../helpers/run-check";

describe("tsconfig-test-coverage", () => {
  it("reads TypeScript test files only", () => {
    expect(filterAccepts(tsconfigTestCoverage, "packages/core/src/chat.test.ts")).toBe(true);
    expect(filterAccepts(tsconfigTestCoverage, "tooling/scripts/tests/work-index.test.mjs")).toBe(
      false,
    );
    expect(filterAccepts(tsconfigTestCoverage, "packages/core/src/chat.ts")).toBe(false);
  });

  it("allows a test the package's tsconfig includes", () => {
    withTree(
      {
        "tooling/validate/package.json": "{}",
        "tooling/validate/tsconfig.json": JSON.stringify({
          include: ["src/**/*.ts", "tests/**/*.ts"],
        }),
        "tooling/validate/tests/unit/runner.test.ts": "export {};\n",
      },
      (tree) => {
        expect(
          runCheckInTree(tsconfigTestCoverage, tree, "tooling/validate/tests/unit/runner.test.ts"),
        ).toEqual([]);
      },
    );
  });

  it("refuses a test the tsconfig excludes", () => {
    withTree(
      {
        "packages/core/package.json": "{}",
        "packages/core/tsconfig.json": JSON.stringify({
          compilerOptions: { composite: true },
          include: ["src/**/*.ts"],
          exclude: ["src/**/*.test.ts"],
        }),
        "packages/core/src/chat.ts": "export const x = 1;\n",
        "packages/core/src/chat.test.ts": "export {};\n",
      },
      (tree) => {
        expect(
          messages(runCheckInTree(tsconfigTestCoverage, tree, "packages/core/src/chat.test.ts")),
        ).toEqual([
          "packages/core/tsconfig.json does not include this test, so check-types never reads it.",
        ]);
      },
    );
  });
});
