import { describe, expect, it } from "vitest";

import { clientBundlePurity } from "../../../src/checks/client-bundle-purity";
import { filterAccepts, messages, runCheckInTree, withTree } from "../../helpers/run-check";

const manifest = (name: string, exports: Record<string, string>) =>
  JSON.stringify({ name, exports });

/** A workspace shaped like Novogent's: an API whose routers reach Hermes, schemas that hold only zod. */
const WORKSPACE: Record<string, string> = {
  "packages/api/package.json": manifest("@novogent/api", {
    ".": "./src/index.ts",
    "./*": "./src/*.ts",
  }),
  "packages/api/src/index.ts": 'import { os } from "@orpc/server";\nexport const o = os;\n',
  "packages/api/src/routers/index.ts":
    'import { o } from "../index";\nimport { botsRouter } from "./bots";\nexport const appRouter = { bots: botsRouter, o };\nexport type AppRouterClient = typeof appRouter;\n',
  "packages/api/src/routers/bots.ts":
    'import type { HermesEvent } from "@novogent/hermes";\nimport { HermesHub } from "@novogent/hermes";\nexport const botsRouter = { hub: HermesHub };\nexport type E = HermesEvent;\n',
  "packages/api/src/schemas/bots.ts":
    'import { z } from "zod";\nexport const botSchema = z.object({});\n',
  "packages/hermes/package.json": manifest("@novogent/hermes", { ".": "./src/index.ts" }),
  "packages/hermes/src/index.ts":
    'import { execFile } from "node:child_process";\nexport const HermesHub = execFile;\n',
  "packages/auth/package.json": manifest("@novogent/auth", {
    ".": "./src/index.ts",
    "./*": "./src/*.ts",
  }),
  "packages/auth/src/index.ts":
    'import { betterAuth } from "better-auth";\nexport const createAuth = betterAuth;\n',
  "packages/core/package.json": manifest("@novogent/core", { ".": "./src/index.ts" }),
  "packages/core/src/index.ts": 'export * from "./chat";\n',
  "packages/core/src/chat.ts":
    'import type { ChatEvent } from "@novogent/api/schemas/bots";\nexport type E = ChatEvent;\n',
  "apps/web/tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"] } } }),
  "apps/web/src/lib/server-helper.ts":
    'import { createAuth } from "@novogent/auth";\nexport const auth = createAuth;\n',
};

describe("client-bundle-purity", () => {
  it("reads web, native, ui, i18n, tokens and core code, not tests or build config", () => {
    expect(filterAccepts(clientBundlePurity, "apps/web/src/routes/_auth/index.tsx")).toBe(true);
    expect(filterAccepts(clientBundlePurity, "apps/native/lib/server.ts")).toBe(true);
    expect(filterAccepts(clientBundlePurity, "packages/ui/src/components/button.tsx")).toBe(true);
    expect(filterAccepts(clientBundlePurity, "packages/i18n/src/index.ts")).toBe(true);
    expect(filterAccepts(clientBundlePurity, "packages/tokens/src/index.ts")).toBe(true);
    expect(filterAccepts(clientBundlePurity, "packages/tokens/src/index.test.ts")).toBe(false);
    expect(filterAccepts(clientBundlePurity, "apps/native/metro.config.js")).toBe(false);
    expect(filterAccepts(clientBundlePurity, "packages/tokens/scripts/native-css.mts")).toBe(false);
    expect(filterAccepts(clientBundlePurity, "apps/server/src/index.ts")).toBe(false);
  });

  it("allows the imports the web app makes today", () => {
    const page = "apps/web/src/utils/orpc.ts";
    const violations = withTree(
      {
        ...WORKSPACE,
        [page]: [
          'import type { AppRouterClient } from "@novogent/api/routers/index";',
          'import type { Bot } from "@novogent/api/schemas/bots";',
          'import { botSchema } from "@novogent/api/schemas/bots";',
          'import { useBotChat } from "@novogent/core";',
          'import { createORPCClient } from "@orpc/client";',
          'import { createAuthClient } from "better-auth/react";',
        ].join("\n"),
      },
      (tree) => runCheckInTree(clientBundlePurity, tree, page),
    );
    expect(violations).toEqual([]);
  });

  it("refuses a direct server-only import", () => {
    const page = "apps/native/components/sign-in.tsx";
    const violations = withTree(
      {
        ...WORKSPACE,
        [page]: 'import { createDb } from "@novogent/db";\nimport { readFile } from "node:fs";\n',
      },
      (tree) => runCheckInTree(clientBundlePurity, tree, page),
    );
    expect(messages(violations)).toEqual([
      'Client code imports the server-only module "@novogent/db".',
      'Client code imports the server-only module "node:fs".',
    ]);
  });

  it("refuses a value import that reaches Hermes through the API routers", () => {
    const page = "apps/web/src/routes/_auth/index.tsx";
    const violations = withTree(
      { ...WORKSPACE, [page]: 'import { appRouter } from "@novogent/api/routers/index";\n' },
      (tree) => runCheckInTree(clientBundlePurity, tree, page),
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain('reaches the server-only module "@novogent/hermes"');
    expect(violations[0]?.message).toContain("packages/api/src/routers/bots.ts");
  });

  it("follows the app alias to the server side of @novogent/auth", () => {
    const page = "apps/web/src/components/user-menu.tsx";
    const violations = withTree(
      { ...WORKSPACE, [page]: 'import { auth } from "@/lib/server-helper";\n' },
      (tree) => runCheckInTree(clientBundlePurity, tree, page),
    );
    // The helper is client code itself, so the leak is reported there, at the crossing import.
    expect(violations).toEqual([]);
    const helper = withTree(WORKSPACE, (tree) =>
      runCheckInTree(clientBundlePurity, tree, "apps/web/src/lib/server-helper.ts"),
    );
    expect(messages(helper)).toEqual([
      'Client code imports the server-only module "@novogent/auth".',
    ]);
  });
});
