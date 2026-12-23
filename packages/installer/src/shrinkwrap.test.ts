import assert from "node:assert/strict";
import { test } from "node:test";

import { shrinkwrap } from "./shrinkwrap.ts";

const LOCK = `
lockfileVersion: '9.0'
importers:
  apps/server:
    dependencies:
      db: { specifier: 'catalog:', version: 1.0.0(zod@4.0.0) }
      util: { specifier: 'catalog:', version: 2.0.0 }
packages:
  db@1.0.0: { resolution: { integrity: sha512-db } }
  '@db/linux@1.0.0': { resolution: { integrity: sha512-linux }, os: [linux], cpu: [x64] }
  util@1.0.0: { resolution: { integrity: sha512-util1 } }
  util@2.0.0: { resolution: { integrity: sha512-util2 }, hasBin: true }
snapshots:
  db@1.0.0(zod@4.0.0):
    dependencies: { util: 1.0.0 }
    optionalDependencies: { '@db/linux': 1.0.0 }
  '@db/linux@1.0.0': { optional: true }
  util@1.0.0: {}
  util@2.0.0: {}
`;
const manifest = {
  name: "novogent",
  version: "1.0.0",
  license: "x",
  bin: {},
  engines: {},
  dependencies: { db: "1.0.0", util: "2.0.0" },
};
const binOf = () => "cli.js";

test("every package under the server's own is pinned to the lockfile's version and hash", () => {
  const { packages } = shrinkwrap(LOCK, "apps/server", manifest, binOf);
  const pinned = Object.fromEntries(
    Object.entries(packages).flatMap(([path, entry]) =>
      "integrity" in entry ? [[path, `${entry.version} ${entry.integrity}`]] : [],
    ),
  );
  assert.deepEqual(pinned, {
    "node_modules/@db/linux": "1.0.0 sha512-linux",
    "node_modules/db": "1.0.0 sha512-db",
    "node_modules/db/node_modules/util": "1.0.0 sha512-util1",
    "node_modules/util": "2.0.0 sha512-util2",
  });
  const native = packages["node_modules/@db/linux"];
  assert.ok(native && "os" in native && native.optional);
  assert.deepEqual(native.os, ["linux"]);
});

test("a package's commands are named, so npm links them, and unknown ones stop the build", () => {
  const { packages } = shrinkwrap(LOCK, "apps/server", manifest, binOf);
  const util = packages["node_modules/util"];
  assert.ok(util && "bin" in util);
  assert.deepEqual(util.bin, { util: "cli.js" });
  assert.throws(
    () => shrinkwrap(LOCK, "apps/server", manifest, () => null),
    /commands of util@2\.0\.0/,
  );
});

test("a package without a content hash, or at another version than the lockfile's, stops the build", () => {
  assert.throws(
    () => shrinkwrap(LOCK.replace("integrity: sha512-util1", ""), "apps/server", manifest, binOf),
    /no content hash for util@1\.0\.0/,
  );
  const other = { ...manifest, dependencies: { db: "1.0.1" } };
  assert.throws(() => shrinkwrap(LOCK, "apps/server", other, binOf), /does not hold db 1\.0\.1/);
});
