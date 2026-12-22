import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { kitFiles, localImports, locks, TEMPLATE, templateManifest } from "../src/app-kit.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

test("the template's lockfile names every package by version and checksum, for this manifest only", () => {
  const manifest = templateManifest(root);
  const lock = readFileSync(join(root, TEMPLATE, "package-lock.json"), "utf8");
  assert.equal(locks(lock, manifest), true);
  for (const [path, entry] of Object.entries(JSON.parse(lock).packages)) {
    if (path === "" || entry.inBundle) continue;
    assert.match(entry.resolved ?? "", /^https:\/\/registry\.npmjs\.org\//, path);
    assert.match(entry.integrity ?? "", /^sha512-/, path);
  }
  const moved = JSON.parse(manifest);
  moved.dependencies.react = "^1.0.0";
  assert.equal(locks(lock, JSON.stringify(moved)), false);
  assert.equal(locks(null, manifest), false);
});

test("the kit carries the shared controls with their imports pointing into it", async () => {
  const files = await kitFiles(root);
  const button = files.get("ui/button.tsx") ?? "";
  assert.match(button, /from "\.\/lib\/utils"/);
  assert.match(files.get("ui/lib/utils.ts") ?? "", /from "\.\/scale"/);
  assert.match(files.get("kit.css") ?? "", /@import "\.\/tokens\.css";/);
  for (const [path, text] of files)
    assert.doesNotMatch(text, /from "@novogent\//, `${path} still imports a workspace package`);
  assert.equal(files.has("ui/sonner.tsx"), false);
});

test("an import the template does not install is refused", () => {
  assert.throws(
    () => localImports('import { useTheme } from "next-themes";\n', "ui/toast.tsx"),
    /does not install/,
  );
  assert.throws(
    () => localImports('import { t } from "@novogent/i18n";\n', "ui/field.tsx"),
    /cannot carry/,
  );
});
