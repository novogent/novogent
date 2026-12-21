import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { kitFiles, localImports } from "../src/app-kit.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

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
