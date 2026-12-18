import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

import {
  checkUpdates,
  classifyUpdate,
  collectPins,
  parseVersion,
  renderTable,
} from "../src/check-updates.mjs";

function workspace(t) {
  const root = mkdtempSync(join(tmpdir(), "novogent-updates-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, value) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof value === "string" ? value : JSON.stringify(value));
  };
  put(
    "pnpm-workspace.yaml",
    "packages:\n  - apps/*\ncatalog:\n  zod: ^4.6.7\ncatalogs:\n  floors:\n    glob: 11.1.0\noverrides:\n  glob: 'catalog:floors'\n",
  );
  put("package.json", { name: "root", devDependencies: { turbo: "^2.11.11", zod: "catalog:" } });
  put("apps/web/package.json", {
    name: "web",
    dependencies: { react: "^19.3.1", ui: "workspace:*", zod: "catalog:" },
    peerDependencies: { typescript: ">=5" },
  });
  return root;
}

test("reads each version part up to its first non-digit and classifies the gap", () => {
  assert.deepEqual(parseVersion("~58.0.17"), [58, 0, 17]);
  assert.deepEqual(parseVersion("1.0.0-rc.5"), [1, 0, 0]);
  assert.equal(classifyUpdate("6.0.3", "7.0.2"), "major");
  assert.equal(classifyUpdate("^5.107.1", "5.108.4"), "minor");
  assert.equal(classifyUpdate("1.7.22", "1.7.29"), "patch");
  assert.equal(classifyUpdate("2.0.0", "2.0.0"), "up-to-date");
  assert.equal(classifyUpdate("2.0.0-beta.1", "1.9.0"), "up-to-date");
  assert.equal(classifyUpdate("1.0.0", "??"), "unknown");
});

test("collects catalog pins first, then manifest pins outside the catalog, root included", (t) => {
  const pins = collectPins(workspace(t));
  assert.deepEqual(
    pins.map(({ name, version, source, inLine }) => [name, version, source, inLine]),
    [
      ["zod", "^4.6.7", "catalog", false],
      ["glob", "11.1.0", "catalog:floors", true],
      ["turbo", "2.11.11", "root", false],
      ["react", "19.3.1", "web", false],
    ],
  );
  assert.equal(collectPins(workspace(t), { catalogOnly: true }).length, 2);
});

test("compares each pin with the registry, an override floor within its own line", async (t) => {
  const requests = [];
  const fetchImpl = async (url) => {
    requests.push(url);
    if (url.endsWith("/glob"))
      return {
        ok: true,
        json: async () => ({
          versions: { "11.1.0": {}, "11.4.2": {}, "12.0.0": {}, "11.5.0-rc.1": {} },
        }),
      };
    if (url.endsWith("/react/latest")) return { ok: false, json: async () => ({}) };
    return {
      ok: true,
      json: async () => ({ version: url.includes("turbo") ? "2.11.13" : "4.6.7" }),
    };
  };
  const entries = await checkUpdates(collectPins(workspace(t)), fetchImpl);
  assert.deepEqual(
    entries.map(({ name, latest, type }) => [name, latest, type]),
    [
      ["zod", "4.6.7", "up-to-date"],
      ["glob", "11.4.2", "minor"],
      ["turbo", "2.11.13", "patch"],
      ["react", "??", "unknown"],
    ],
  );
  assert.ok(requests.includes("https://registry.npmjs.org/glob"));
  const table = renderTable(entries);
  assert.match(table, /^Outdated packages \(3\/4\)/);
  assert.match(table, /0 major {2}1 minor {2}1 patch {2}1 up to date/);
  assert.equal(renderTable(entries.slice(0, 1)), "All 1 packages are up to date.");
});
