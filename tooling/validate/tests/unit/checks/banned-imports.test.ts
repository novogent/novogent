import { describe, expect, it } from "vitest";

import { bannedImports } from "../../../src/checks/banned-imports";
import { filterAccepts, messages, runCheck } from "../../helpers/run-check";

describe("banned-imports", () => {
  it("reads source, scripts and manifests everywhere", () => {
    expect(filterAccepts(bannedImports, "apps/web/src/main.tsx")).toBe(true);
    expect(filterAccepts(bannedImports, "scripts/dev/setup-hermes.mjs")).toBe(true);
    expect(filterAccepts(bannedImports, "packages/api/package.json")).toBe(true);
    expect(filterAccepts(bannedImports, "README.md")).toBe(false);
  });

  it("allows ordinary imports and the runtime loading packages/hermes does", () => {
    expect(
      runCheck(bannedImports, {
        relativePath: "apps/web/src/utils/orpc.ts",
        content:
          'import { createORPCClient } from "@orpc/client";\nimport { RPCLink } from "@orpc/client/fetch";\n',
      }),
    ).toEqual([]);
    expect(
      runCheck(bannedImports, {
        relativePath: "packages/hermes/src/gateway-module.ts",
        content: [
          'import { tsImport } from "tsx/esm/api";',
          'import type { Shape } from "../../../.dev/hermes-agent/apps/shared/src/node/gateway-client";',
          "export const load = (url: string) => tsImport(url, import.meta.url);",
        ].join("\n"),
      }),
    ).toEqual([]);
  });

  it("refuses compromised packages in imports, require and manifests", () => {
    const violations = runCheck(bannedImports, {
      relativePath: "apps/server/src/index.ts",
      content: 'import axios from "axios";\nconst crypto = require("plain-crypto-js/lib");\n',
    });
    expect(violations.map((v) => v.line)).toEqual([1, 2]);
    expect(messages(violations)[0]).toMatch(/^Banned package "axios"/);
    const manifest = runCheck(bannedImports, {
      relativePath: "apps/web/package.json",
      content: JSON.stringify({ dependencies: { axios: "^1.0.0" } }),
    });
    expect(manifest).toHaveLength(1);
  });

  it("refuses Hermes paths outside packages/hermes and the dashboard everywhere", () => {
    const client = runCheck(bannedImports, {
      relativePath: "apps/server/src/services.ts",
      content:
        'import { GatewayClient } from "/home/user/.hermes/hermes-agent/apps/shared/src/node/gateway-client.ts";\n',
    });
    expect(messages(client)).toEqual([
      '"/home/user/.hermes/hermes-agent/apps/shared/src/node/gateway-client.ts" reaches into a Hermes install; only packages/hermes loads Hermes code.',
    ]);
    const dashboard = runCheck(bannedImports, {
      relativePath: "packages/hermes/src/connection.ts",
      content: 'import { App } from "~/.hermes/hermes-agent/web/src/App";\n',
    });
    expect(messages(dashboard)[0]).toContain("Hermes dashboard's interface");
  });
});
