import { describe, expect, it } from "vitest";

import { testFileLocation } from "../../../src/checks/test-file-location";
import { filterAccepts, messages, runCheckInTree, withTree } from "../../helpers/run-check";

const manifest = (scripts: Record<string, string>) =>
  JSON.stringify({ name: "@novogent/x", scripts });

describe("test-file-location", () => {
  it("reads test files in apps, packages and tooling", () => {
    expect(filterAccepts(testFileLocation, "packages/core/src/chat.test.ts")).toBe(true);
    expect(filterAccepts(testFileLocation, "tooling/scripts/tests/work-index.test.mjs")).toBe(true);
    expect(filterAccepts(testFileLocation, "packages/core/src/chat.ts")).toBe(false);
  });

  it("allows a test its package's node --test or vitest script selects", () => {
    withTree(
      {
        "packages/core/package.json": manifest({ test: "node --test src/*.test.ts" }),
        "packages/core/src/chat.test.ts": "",
        "tooling/validate/package.json": manifest({ test: "heavy-lock vitest run" }),
        "tooling/validate/vitest.config.ts":
          'import { defineConfig } from "vitest/config";\nexport default defineConfig({ test: { include: ["tests/**/*.test.ts"] } });\n',
        "tooling/validate/tests/unit/runner.test.ts": "",
        "tooling/e2e/package.json": manifest({ smoke: "playwright test" }),
        "tooling/e2e/specs/smoke/chat.spec.ts": "",
      },
      (tree) => {
        expect(runCheckInTree(testFileLocation, tree, "packages/core/src/chat.test.ts")).toEqual(
          [],
        );
        expect(
          runCheckInTree(testFileLocation, tree, "tooling/validate/tests/unit/runner.test.ts"),
        ).toEqual([]);
        expect(
          runCheckInTree(testFileLocation, tree, "tooling/e2e/specs/smoke/chat.spec.ts"),
        ).toEqual([]);
      },
    );
  });

  it("refuses a test the script's glob misses and a package without a test script", () => {
    withTree(
      {
        "packages/core/package.json": manifest({ test: "node --test src/*.test.ts" }),
        "packages/core/src/react/use-bot-chat.test.ts": "",
        "packages/api/package.json": manifest({ "check-types": "tsc -b" }),
        "packages/api/src/routers/bots.test.ts": "",
        "packages/hermes/package.json": manifest({ test: "heavy-lock tsx --test src/*.test.ts" }),
        "packages/hermes/src/install.test.ts": "",
        "packages/hermes/src/plugin/read.test.ts": "",
      },
      (tree) => {
        expect(
          messages(
            runCheckInTree(testFileLocation, tree, "packages/core/src/react/use-bot-chat.test.ts"),
          ),
        ).toEqual([
          "node --test in packages/core/package.json selects src/*.test.ts, which does not include src/react/use-bot-chat.test.ts; the test never runs.",
        ]);
        expect(
          messages(runCheckInTree(testFileLocation, tree, "packages/api/src/routers/bots.test.ts")),
        ).toEqual(['packages/api/package.json has no "test" script, so this test never runs.']);
        expect(
          runCheckInTree(testFileLocation, tree, "packages/hermes/src/install.test.ts"),
        ).toEqual([]);
        expect(
          messages(
            runCheckInTree(testFileLocation, tree, "packages/hermes/src/plugin/read.test.ts"),
          ),
        ).toEqual([
          "tsx --test in packages/hermes/package.json selects src/*.test.ts, which does not include src/plugin/read.test.ts; the test never runs.",
        ]);
      },
    );
  });
});
