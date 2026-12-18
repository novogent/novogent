import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  baselinePath,
  baselineText,
  checkDeadcode,
  findingKeys,
  shrinkBaseline,
} from "../src/check-deadcode.mjs";

function root(baseline) {
  const directory = mkdtempSync(join(tmpdir(), "deadcode-check-"));
  if (baseline) {
    mkdirSync(join(directory, "tooling/scripts"), { recursive: true });
    writeFileSync(join(directory, baselinePath), `${JSON.stringify(baseline, null, 2)}\n`);
  }
  return directory;
}

const report = (...issues) => ({ issues });

test("a clean report passes", () => {
  const result = checkDeadcode(report(), root());
  assert.equal(result.ok, true);
});

test("an unused file fails even when the baseline lists it", () => {
  const key = "files src/old.ts src/old.ts";
  const result = checkDeadcode(
    report({ file: "src/old.ts", files: [{ name: "src/old.ts" }] }),
    root([key]),
  );
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /files must stay empty/);
});

test("an unlisted dependency fails", () => {
  const result = checkDeadcode(
    report({ file: "a/package.json", unlisted: [{ name: "dayjs" }] }),
    root(),
  );
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /unlisted a\/package.json dayjs/);
});

test("a baselined unused export passes and a new one fails", () => {
  const baselined = report({ file: "src/a.ts", exports: [{ name: "old" }] });
  assert.equal(checkDeadcode(baselined, root(["exports src/a.ts old"])).ok, true);
  const added = report({
    file: "src/a.ts",
    exports: [{ name: "old" }, { name: "fresh" }],
  });
  const result = checkDeadcode(added, root(["exports src/a.ts old"]));
  assert.equal(result.ok, false);
  assert.deepEqual(result.errors, [
    "exports src/a.ts fresh: new unused exports entry; remove it, use it, or stop exporting it",
  ]);
});

test("a baseline entry knip no longer reports fails until the baseline shrinks", () => {
  const directory = root(["exports src/a.ts gone", "types src/b.ts Kept"]);
  const current = report({ file: "src/b.ts", types: [{ name: "Kept" }] });
  assert.equal(checkDeadcode(current, directory).ok, false);
  assert.equal(shrinkBaseline(current, directory), 1);
  assert.deepEqual(JSON.parse(readFileSync(join(directory, baselinePath), "utf8")), [
    "types src/b.ts Kept",
  ]);
  assert.equal(checkDeadcode(current, directory).ok, true);
});

test("shrinking never adds a finding to the baseline", () => {
  const directory = root([]);
  shrinkBaseline(report({ file: "src/a.ts", exports: [{ name: "fresh" }] }), directory);
  assert.deepEqual(JSON.parse(readFileSync(join(directory, baselinePath), "utf8")), []);
});

test("the baseline is written as the formatter prints it, so the format check passes", () => {
  const formatted = (text) => {
    const directory = mkdtempSync(join(tmpdir(), "deadcode-format-"));
    const file = join(directory, "baseline.json");
    writeFileSync(file, text);
    const run = spawnSync("pnpm", ["exec", "oxfmt", "--check", file], { encoding: "utf8" });
    return run.status;
  };
  const short = ["types apps/server/src/context.ts Context"];
  const long = Array.from(
    { length: 4 },
    (_, i) => `exports packages/api/src/module-${i}.ts name${i}`,
  );
  assert.equal(baselineText([]), "[]\n");
  assert.equal(baselineText(short), `["types apps/server/src/context.ts Context"]\n`);
  assert.equal(baselineText(long).split("\n").length, long.length + 3);
  for (const keys of [[], short, long]) assert.equal(formatted(baselineText(keys)), 0);
});

test("keys a duplicate group by its names and skips ungated categories", () => {
  const keys = findingKeys(
    report({
      file: "src/a.ts",
      duplicates: [[{ name: "router" }, { name: "default" }]],
      optionalPeerDependencies: [{ name: "react" }],
    }),
  );
  assert.deepEqual([...keys], ["duplicates src/a.ts router|default"]);
});
