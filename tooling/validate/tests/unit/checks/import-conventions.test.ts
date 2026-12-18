import { describe, expect, it } from "vitest";

import { importConventions } from "../../../src/checks/import-conventions";
import { filterAccepts, messages, runCheckInTree, withTree } from "../../helpers/run-check";

const MANIFESTS = {
  "packages/core/package.json": JSON.stringify({ name: "@novogent/core" }),
  "packages/api/package.json": JSON.stringify({ name: "@novogent/api" }),
  "apps/web/package.json": JSON.stringify({ name: "web" }),
};

const check = (relativePath: string, content: string) =>
  withTree({ ...MANIFESTS, [relativePath]: content }, (tree) =>
    runCheckInTree(importConventions, tree, relativePath),
  );

describe("import-conventions", () => {
  it("reads source in apps, packages and tooling", () => {
    expect(filterAccepts(importConventions, "packages/core/src/chat.ts")).toBe(true);
    expect(filterAccepts(importConventions, "tooling/e2e/src/stack/vite.config.mjs")).toBe(true);
    expect(filterAccepts(importConventions, "scripts/dev/setup-hermes.mjs")).toBe(false);
  });

  it("allows in-unit relative imports, package names, app aliases in apps and tooling reaching an app", () => {
    expect(
      check(
        "packages/core/src/react/use-bot-chat.ts",
        'import { chatReducer } from "../chat";\nimport type { AppRouterClient } from "@novogent/api/routers/index";\n',
      ),
    ).toEqual([]);
    expect(
      check("apps/web/src/main.tsx", 'import { authClient } from "@/lib/auth-client";\n'),
    ).toEqual([]);
    expect(
      check(
        "tooling/e2e/src/stack/vite.config.mjs",
        'import web from "../../../../apps/web/vite.config.ts";\n',
      ),
    ).toEqual([]);
  });

  it("refuses a relative path into a package or, from an app, into another app", () => {
    expect(
      messages(
        check(
          "apps/web/src/utils/orpc.ts",
          'import type { AppRouterClient } from "../../../../packages/api/src/routers/index";\n',
        ),
      ),
    ).toEqual([
      'Relative import "../../../../packages/api/src/routers/index" reaches into @novogent/api.',
    ]);
    expect(
      messages(
        check("apps/native/utils/orpc.ts", 'import { link } from "../../web/src/utils/orpc";\n'),
      ),
    ).toEqual(['Relative import "../../web/src/utils/orpc" reaches into the app apps/web.']);
  });

  it("refuses an app alias in package code", () => {
    expect(
      messages(
        check("packages/ui/src/components/button.tsx", 'import { cn } from "@/lib/utils";\n'),
      ),
    ).toEqual(['App alias "@/lib/utils" in package code resolves only inside one app.']);
  });
});
