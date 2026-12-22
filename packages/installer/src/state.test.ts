import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { layoutOf } from "./layout.ts";
import { parseEnv, renderEnv, securePrivate } from "./state.ts";

test(
  "an installation's folders are its owner's alone, new or left open by an earlier version",
  { skip: process.platform === "win32" },
  (t) => {
    const root = mkdtempSync(join(tmpdir(), "novogent-private-"));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const mode = (path: string) => (statSync(path).mode & 0o777).toString(8);
    const fresh = layoutOf(join(root, "fresh"));
    securePrivate(fresh);
    for (const folder of [fresh.home, join(fresh.home, "data"), fresh.logs])
      assert.equal(mode(folder), "700");

    const open = layoutOf(join(root, "open"));
    const workspace = join(open.home, "workspace");
    const log = join(open.logs, "server.log");
    for (const folder of [join(open.home, "data"), open.logs, workspace])
      mkdirSync(folder, { recursive: true, mode: 0o755 });
    for (const file of [open.database, log]) writeFileSync(file, "", { mode: 0o644 });
    securePrivate(open);
    for (const folder of [open.home, join(open.home, "data"), open.logs])
      assert.equal(mode(folder), "700");
    for (const file of [open.database, log]) assert.equal(mode(file), "600");
    // The working folder may be shared on purpose; the closed home already covers one inside it.
    assert.equal(mode(workspace), "755");
  },
);

test("the env file keeps every value through a write and a read", () => {
  const values = {
    PATH: "/usr/local/bin:/usr/bin",
    NOVOGENT_URL: "https://novogent.example.com",
    TRUSTED_ORIGINS: "http://localhost:5731,http://192.168.1.20:5731",
    NOVOGENT_WORKSPACE: "/home/ada/My Work",
  };
  const text = renderEnv({ ...values, HERMES_HOME: undefined, HOST: "" }, "header");
  assert.deepEqual(parseEnv(text), values);
});

test("a value with a line break is refused instead of splitting the file", () => {
  assert.throws(() => renderEnv({ NOVOGENT_URL: "https://a.example\nHOST=0.0.0.0" }, "header"));
});
