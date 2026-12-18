import { describe, expect, it } from "vitest";

import { hermesServerOnly } from "../../../src/checks/hermes-server-only";
import { filterAccepts, messages, runCheck } from "../../helpers/run-check";

describe("hermes-server-only", () => {
  it("reads every unit except the server, the API routers, the installer and packages/hermes", () => {
    expect(filterAccepts(hermesServerOnly, "apps/web/src/routes/_auth/index.tsx")).toBe(true);
    expect(filterAccepts(hermesServerOnly, "packages/core/src/chat.ts")).toBe(true);
    expect(filterAccepts(hermesServerOnly, "tooling/e2e/src/stack/start.mjs")).toBe(true);
    expect(filterAccepts(hermesServerOnly, "apps/native/package.json")).toBe(true);
    expect(filterAccepts(hermesServerOnly, "apps/server/src/services.ts")).toBe(false);
    expect(filterAccepts(hermesServerOnly, "packages/api/src/routers/bots.ts")).toBe(false);
    expect(filterAccepts(hermesServerOnly, "packages/hermes/src/hub.ts")).toBe(false);
    expect(filterAccepts(hermesServerOnly, "packages/installer/src/detect/hermes.ts")).toBe(false);
    expect(filterAccepts(hermesServerOnly, "apps/cli/src/commands/serve.ts")).toBe(false);
    expect(filterAccepts(hermesServerOnly, "apps/desktop/src/main/installer.ts")).toBe(true);
  });

  it("allows a client that reaches Bots through the API", () => {
    const violations = runCheck(hermesServerOnly, {
      relativePath: "apps/web/src/utils/orpc.ts",
      content: [
        'import type { AppRouterClient } from "@novogent/api/routers/index";',
        'import { createORPCClient } from "@orpc/client";',
        "export const client: AppRouterClient = createORPCClient(link);",
      ].join("\n"),
    });
    expect(violations).toEqual([]);
  });

  it("refuses a Hermes import in a client, type-only included", () => {
    const violations = runCheck(hermesServerOnly, {
      relativePath: "apps/web/src/routes/_auth/bots/$botId.tsx",
      content: [
        'import type { HermesEvent } from "@novogent/hermes";',
        'import { HermesHub } from "@novogent/hermes/src/hub";',
      ].join("\n"),
    });
    expect(messages(violations)).toEqual([
      'Type import of "@novogent/hermes" outside the server; Hermes is reached only through the Novogent API.',
      'Import of "@novogent/hermes/src/hub" outside the server; Hermes is reached only through the Novogent API.',
    ]);
  });

  it("refuses a relative path into packages/hermes", () => {
    const violations = runCheck(hermesServerOnly, {
      relativePath: "packages/core/src/react/use-bot-chat.ts",
      content: 'import { normalizeEvent } from "../../../hermes/src/events";\n',
    });
    expect(violations).toHaveLength(1);
    expect(violations[0]?.line).toBe(1);
  });

  it("refuses a Hermes dependency in a client manifest", () => {
    const manifest = JSON.stringify(
      {
        name: "web",
        dependencies: { "@novogent/api": "workspace:*", "@novogent/hermes": "workspace:*" },
      },
      null,
      2,
    );
    const violations = runCheck(hermesServerOnly, {
      relativePath: "apps/web/package.json",
      content: manifest,
    });
    expect(violations).toHaveLength(1);
    expect(violations[0]?.line).toBe(5);
  });
});
