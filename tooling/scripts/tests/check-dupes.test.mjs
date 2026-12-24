import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import {
  classify,
  compareFingerprints,
  isSharedLayout,
  ownerOf,
  runJscpd,
  shrunk,
  summarize,
} from "../src/check-dupes.mjs";

const counts = (entries) => new Map(Object.entries(entries));

test("owners resolve to the workspace package under apps, packages or tooling", () => {
  assert.equal(ownerOf("packages/core/src/chat.ts"), "packages/core");
  assert.equal(ownerOf("packages/ui/src/components/button.tsx"), "packages/ui");
  assert.equal(ownerOf("apps/web/src/main.tsx"), "apps/web");
  assert.equal(ownerOf("tooling/context/src/cli.ts"), "tooling/context");
  assert.notEqual(ownerOf("apps/server/src/index.ts"), ownerOf("packages/api/src/index.ts"));
});

test("a clone across two packages is cross-owner, one inside a package is local", () => {
  assert.equal(classify("apps/web/src/a.tsx", "apps/native/components/a.tsx"), "cross-owner");
  assert.equal(classify("packages/core/src/a.ts", "packages/core/src/react/b.ts"), "local");
});

test("clones are grouped by kind and owner pair, largest first", () => {
  const groups = summarize([
    { first: "apps/web/src/a.tsx", second: "apps/web/src/b.tsx", lines: 10 },
    { first: "apps/web/src/c.tsx", second: "apps/web/src/d.tsx", lines: 5 },
    { first: "apps/native/components/a.tsx", second: "apps/web/src/a.tsx", lines: 40 },
  ]);
  assert.deepEqual(
    groups.map((group) => [group.key, group.lines, group.clones]),
    [
      ["cross-owner apps/native <-> apps/web", 40, 1],
      ["local apps/web", 15, 2],
    ],
  );
});

test("an unchanged scan passes", () => {
  const result = compareFingerprints(counts({ a: 1, b: 2 }), counts({ a: 1, b: 2 }));
  assert.equal(result.ok, true);
  assert.equal(result.count, 3);
});

test("a new clone fails with its location", () => {
  const clone = {
    lines: 12,
    first: "x.ts",
    firstStart: 3,
    second: "y.ts",
    secondStart: 9,
  };
  const result = compareFingerprints(counts({ a: 1, c: 1 }), counts({ a: 1 }), [clone]);
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /new clone \(12 lines\): x\.ts:3 <-> y\.ts:9/);
});

test("a screen's layout may stand on the web and the phone, what it reads may not", () => {
  const [native, web] = ["apps/native/components/a.tsx", "apps/web/src/components/a.tsx"];
  const layout = `<Card title={t("a")}><Row label={name} onPress={open} /></Card>`;
  assert.equal(isSharedLayout(native, web, layout), true);
  assert.equal(isSharedLayout(native, web, `useQuery(orpc.bots.list.queryOptions());`), false);
  assert.equal(isSharedLayout(web, "apps/web/src/components/b.tsx", layout), false);
  const passed = compareFingerprints(counts({ a: 1, c: 1 }), counts({ a: 1 }), [], 1);
  assert.equal(passed.ok, true);
});

test("another copy of a baselined fragment fails", () => {
  const result = compareFingerprints(counts({ a: 3 }), counts({ a: 2 }));
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /1 new clones without a reported location/);
});

test("a removed clone fails until the baseline shrinks", () => {
  const result = compareFingerprints(counts({ a: 1 }), counts({ a: 2, b: 1 }));
  assert.equal(result.ok, false);
  assert.match(result.errors[0], /2 baselined clones no longer exist/);
});

test("a shared import list is no clone, while shared logic is", () => {
  // jscpd reports real paths, and the temporary directory may sit behind a symlink.
  const root = realpathSync(mkdtempSync(join(tmpdir(), "dupes-fixture-")));
  const imports = Array.from(
    { length: 12 },
    (_, index) => `import { member${index}, other${index} } from "@scope/package-${index}";`,
  ).join("\n");
  const logic = `export const total = (rows: Row[]) => {
  let sum = 0;
  for (const row of rows) {
    if (row.amount > 0 && row.currency === "EUR") sum += row.amount * row.quantity - row.discount;
    else if (row.amount < 0) sum -= row.refund + row.fee;
  }
  return { sum, count: rows.length, average: sum / rows.length, empty: rows.length === 0 };
};
`;
  const scan = () => {
    const run = runJscpd(root, () => []);
    rmSync(run.output, { recursive: true, force: true });
    return run.clones;
  };
  try {
    mkdirSync(join(root, "packages", "a"), { recursive: true });
    mkdirSync(join(root, "apps"));
    writeFileSync(join(root, "packages/a/first.ts"), `${imports}\n\nexport const a = 1;\n`);
    writeFileSync(join(root, "packages/a/second.ts"), `${imports}\n\nexport const b = 2;\n`);
    assert.deepEqual(scan(), []);

    writeFileSync(join(root, "packages/a/third.ts"), logic);
    writeFileSync(join(root, "packages/a/fourth.ts"), logic);
    assert.deepEqual(
      scan().map((clone) => [clone.first, clone.second].sort()),
      [["packages/a/fourth.ts", "packages/a/third.ts"]],
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("generated modules, translations and tests are not scanned, tooling is", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "dupes-generated-")));
  const logic = `export const total = (rows: Row[]) => {
  let sum = 0;
  for (const row of rows) {
    if (row.amount > 0 && row.currency === "EUR") sum += row.amount * row.quantity - row.discount;
    else if (row.amount < 0) sum -= row.refund + row.fee;
  }
  return { sum, count: rows.length, average: sum / rows.length, empty: rows.length === 0 };
};
`;
  const put = (path) => {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), logic);
  };
  try {
    put("apps/web/src/routeTree.gen.ts");
    put("apps/server/src/env.ts");
    put("packages/i18n/src/locales/en/chat.ts");
    put("packages/core/src/chat.test.ts");
    put("packages/core/src/chat.ts");
    const scan = () => {
      const run = runJscpd(root, () => []);
      rmSync(run.output, { recursive: true, force: true });
      return run.clones.map((clone) => [clone.first, clone.second].sort());
    };
    assert.deepEqual(scan(), []);
    put("tooling/context/src/total.ts");
    assert.deepEqual(scan(), [["packages/core/src/chat.ts", "tooling/context/src/total.ts"]]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("shrinking drops and lowers entries but never adds or raises one", () => {
  const kept = shrunk(counts({ a: 1, b: 5, new: 1 }), counts({ a: 2, b: 3, gone: 1 }));
  assert.deepEqual(Object.fromEntries(kept), { a: 1, b: 3 });
});
