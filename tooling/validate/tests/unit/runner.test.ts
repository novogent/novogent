import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { baselinePath } from "../../src/baseline";
import { InvalidTargetError, runValidation } from "../../src/runner";
import type { CheckDefinition, CliOptions } from "../../src/types";
import { withTree } from "../helpers/run-check";

/** Reports one finding per `TODO_TEXT` marker, so a test controls the count by editing content. */
const markerCheck: CheckDefinition = {
  id: "marker",
  name: "Marker",
  severity: "error",
  baseline: true,
  fileFilter: (path) => path.startsWith("apps/"),
  check: (ctx) =>
    [...ctx.content.matchAll(/TODO_TEXT/g)].map(() => ({
      checkId: "marker",
      severity: "error" as const,
      file: ctx.relativePath,
      line: 1,
      column: 1,
      message: "marker",
    })),
};

const run = (root: string, options: CliOptions) =>
  runValidation(options, { repoRoot: root, cwd: root, checks: [markerCheck] });

const git = (root: string, ...args: string[]) =>
  execFileSync("git", args, { cwd: root, stdio: "pipe", encoding: "utf8" });

const initRepository = (root: string) => {
  git(root, "init", "-q");
  git(root, "add", ".");
};

describe("runValidation baselines", () => {
  const files = (count: number, baseline?: Record<string, number>) => ({
    "apps/web/src/a.ts": "TODO_TEXT ".repeat(count),
    ...(baseline ? { [baselinePath("marker")]: JSON.stringify(baseline) } : {}),
  });

  it("passes a file at its baseline entry and fails one that gains a finding", () => {
    withTree(files(2, { "apps/web/src/a.ts": 2 }), (tree) => {
      expect(run(tree.root, { mode: "path", paths: ["apps/web/src/a.ts"] }).errors).toEqual([]);
    });
    withTree(files(3, { "apps/web/src/a.ts": 2 }), (tree) => {
      const { errors } = run(tree.root, { mode: "path", paths: ["apps/web/src/a.ts"] });
      expect(errors).toHaveLength(3);
      expect(errors[0]?.message).toBe("marker (3 in this file, baseline 2)");
    });
  });

  it("fails a file that falls below its entry until the entry is lowered", () => {
    withTree(files(1, { "apps/web/src/a.ts": 2 }), (tree) => {
      const { errors } = run(tree.root, { mode: "path", paths: ["apps/web/src/a.ts"] });
      expect(errors.map((error) => error.message)).toEqual([
        "marker findings fell to 1 (baseline 2).",
      ]);
    });
  });

  it("reports every finding with --no-baseline", () => {
    withTree(files(2, { "apps/web/src/a.ts": 2 }), (tree) => {
      expect(
        run(tree.root, { mode: "path", paths: ["apps/web/src/a.ts"], ignoreBaselines: true })
          .errors,
      ).toHaveLength(2);
    });
  });

  it("reports a stale entry in a whole-repository run and shrinks it on request", () => {
    withTree(files(1, { "apps/web/src/a.ts": 2, "apps/web/src/deleted.ts": 1 }), (tree) => {
      initRepository(tree.root);
      const stale = run(tree.root, { mode: "all" });
      expect(stale.errors.map((error) => error.message).sort()).toEqual([
        'Baseline entry "apps/web/src/deleted.ts" names a file the check no longer reads.',
        "marker findings fell to 1 (baseline 2).",
      ]);
      const shrunk = run(tree.root, { mode: "all", shrinkBaselines: true });
      expect(shrunk.errors).toEqual([]);
      expect(shrunk.baselinesWritten).toEqual([baselinePath("marker")]);
      expect(JSON.parse(readFileSync(join(tree.root, baselinePath("marker")), "utf8"))).toEqual({
        "apps/web/src/a.ts": 1,
      });
    });
  });

  it("never raises an entry when shrinking", () => {
    withTree(files(3, { "apps/web/src/a.ts": 2 }), (tree) => {
      initRepository(tree.root);
      const result = run(tree.root, { mode: "all", shrinkBaselines: true });
      expect(result.errors).toHaveLength(3);
      expect(result.baselinesWritten).toEqual([]);
    });
  });

  it("reports a malformed baseline as an error instead of passing", () => {
    withTree({ "apps/web/src/a.ts": "", [baselinePath("marker")]: "{ not json" }, (tree) => {
      const { errors } = run(tree.root, { mode: "path", paths: ["apps/web/src/a.ts"] });
      expect(errors[0]?.file).toBe(baselinePath("marker"));
    });
  });
});

describe("runValidation targets", () => {
  it("validates the staged content, not the working tree", () => {
    withTree({ "apps/web/src/a.ts": "TODO_TEXT" }, (tree) => {
      initRepository(tree.root);
      writeFileSync(join(tree.root, "apps/web/src/a.ts"), "clean now");
      expect(run(tree.root, { mode: "staged" }).errors).toHaveLength(1);
      git(tree.root, "add", ".");
      expect(run(tree.root, { mode: "staged" }).errors).toEqual([]);
    });
  });

  it("runs nothing when nothing is staged", () => {
    withTree({ "apps/web/src/a.ts": "TODO_TEXT" }, (tree) => {
      git(tree.root, "init", "-q");
      const result = run(tree.root, { mode: "staged" });
      expect(result.checksRun).toBe(0);
      expect(result.errors).toEqual([]);
    });
  });

  it("refuses a path that does not exist, an unknown check and an empty repository listing", () => {
    withTree({ "apps/web/src/a.ts": "" }, (tree) => {
      expect(() => run(tree.root, { mode: "path", paths: ["apps/web/src/missing.ts"] })).toThrow(
        InvalidTargetError,
      );
      expect(() => run(tree.root, { mode: "path", paths: ["apps/web"], only: ["nope"] })).toThrow(
        InvalidTargetError,
      );
      expect(() =>
        run(tree.root, { mode: "path", paths: ["apps/web"], shrinkBaselines: true }),
      ).toThrow(InvalidTargetError);
      git(tree.root, "init", "-q");
      writeFileSync(join(tree.root, ".gitignore"), "*\n");
      expect(() => run(tree.root, { mode: "all" })).toThrow(InvalidTargetError);
    });
  });
});
