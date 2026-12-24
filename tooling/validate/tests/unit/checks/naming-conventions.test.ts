import { describe, expect, it } from "vitest";

import { namingConventions } from "../../../src/checks/naming-conventions";
import { filterAccepts, messages, runCheck } from "../../helpers/run-check";

describe("naming-conventions", () => {
  it("exempts router convention files, dotted tool files, declarations and generated output", () => {
    for (const path of [
      "apps/native/app/_layout.tsx",
      "apps/native/app/+not-found.tsx",
      "apps/native/app/(app)/board/[cardId].tsx",
      "apps/web/src/routes/__root.tsx",
      "apps/web/src/routes/_auth/bots/$botId.tsx",
      "apps/web/vite.config.ts",
      "packages/core/src/chat.test.ts",
      "packages/i18n/src/i18next.d.ts",
      "apps/web/src/routeTree.gen.ts",
      "packages/core/src/index.ts",
    ]) {
      expect(filterAccepts(namingConventions, path), path).toBe(false);
    }
  });

  it("allows a kebab-case name", () => {
    expect(
      runCheck(namingConventions, { relativePath: "packages/core/src/react/use-bot-chat.ts" }),
    ).toEqual([]);
    expect(
      runCheck(namingConventions, { relativePath: "apps/native/app/(drawer)/(tabs)/two.tsx" }),
    ).toEqual([]);
  });

  it("refuses camelCase, PascalCase and snake_case names", () => {
    expect(
      messages(
        runCheck(namingConventions, { relativePath: "apps/web/src/components/BotFace.tsx" }),
      ),
    ).toEqual(['File name "BotFace.tsx" is not kebab-case.']);
    expect(
      runCheck(namingConventions, { relativePath: "packages/hermes/src/gatewayModule.ts" })[0]
        ?.suggestion,
    ).toContain('"gateway-module.ts"');
    expect(
      runCheck(namingConventions, { relativePath: "scripts/dev/fake_model.mjs" }),
    ).toHaveLength(1);
  });
});
