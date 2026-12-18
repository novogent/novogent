import { describe, expect, it } from "vitest";

import { translationKeyResolution } from "../../../src/checks/translation-key-resolution";
import { filterAccepts, messages, runCheckInTree, withTree } from "../../helpers/run-check";

const DIR = "packages/i18n/src/locales/en";
const CATALOG = {
  [`${DIR}/common.ts`]: `export const common = { retry: "Try again", back: "Back" } as const;\n`,
  [`${DIR}/bots.ts`]: `export const bots = {\n  title: "Bots",\n  count_one: "{{count}} Bot",\n  count_other: "{{count}} Bots",\n} as const;\n`,
  [`${DIR}/bot-state.ts`]: `export const botState = { idle: "Idle", thinking: "Thinking" } as const;\n`,
  [`${DIR}/chat.ts`]: `export const chat = { placeholder: "Message {{name}}", send: "Send" } as const;\n`,
};

const PAGE = "apps/web/src/routes/_auth/bots/$botId.tsx";

const check = (page: string) =>
  withTree({ ...CATALOG, [PAGE]: page }, (tree) =>
    runCheckInTree(translationKeyResolution, tree, PAGE),
  );

describe("translation-key-resolution", () => {
  it("reads client code that can call t()", () => {
    expect(filterAccepts(translationKeyResolution, PAGE)).toBe(true);
    expect(filterAccepts(translationKeyResolution, "packages/core/src/react/use-bot-chat.ts")).toBe(
      true,
    );
    expect(filterAccepts(translationKeyResolution, "packages/ui/src/components/field.tsx")).toBe(
      true,
    );
    expect(filterAccepts(translationKeyResolution, "apps/server/src/index.ts")).toBe(false);
    expect(filterAccepts(translationKeyResolution, "apps/web/src/routes/index.test.tsx")).toBe(
      false,
    );
  });

  it("allows keys the English catalog holds, plurals, prefixes and template heads", () => {
    const violations = check(`
      import { useTranslation, type TFunction } from "@novogent/i18n";
      function stateLabel(t: TFunction, state: string) {
        return t(\`botState.\${state}\`);
      }
      export function Page({ name, count }: { name: string; count: number }) {
        const { t } = useTranslation();
        const { t: tChat } = useTranslation(undefined, { keyPrefix: "chat" });
        return (
          <main title={t("common.back")}>
            {t("bots.count", { count })}
            {tChat("placeholder", { name })}
            {t("translation:chat.send")}
            {t(\`\${name}.x\`)}
            {t("missing.key", { defaultValue: "Fallback" })}
            <Trans i18nKey="common.retry" />
          </main>
        );
      }
    `);
    expect(violations).toEqual([]);
  });

  it("refuses a missing key, a group and a template head nothing starts with", () => {
    const violations = check(`
      import { useTranslation } from "@novogent/i18n";
      export function Page({ state }: { state: string }) {
        const { t } = useTranslation();
        return (
          <main>
            {t("bots.titel")}
            {t("chat")}
            {t(\`botStatus.\${state}\`)}
            <Trans i18nKey="common.missing" />
          </main>
        );
      }
    `);
    expect(messages(violations)).toEqual([
      'Translation key "bots.titel" is not in packages/i18n/src/locales/en.',
      'Translation key "chat" names a group of strings, not a string.',
      'No key in packages/i18n/src/locales/en starts with "botStatus.".',
      'Translation key "common.missing" is not in packages/i18n/src/locales/en.',
    ]);
  });

  it("leaves a t it cannot trace unchecked", () => {
    const violations = check(`
      const t = (key: string) => key;
      export const label = t("not.a.translation");
    `);
    expect(violations).toEqual([]);
  });
});
