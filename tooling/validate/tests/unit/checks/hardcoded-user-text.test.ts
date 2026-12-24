import { describe, expect, it } from "vitest";

import { hardcodedUserText, hasWords } from "../../../src/checks/hardcoded-user-text";
import { filterAccepts, messages, runCheck } from "../../helpers/run-check";

const PAGE = "apps/web/src/routes/_auth/bots/$botId.tsx";
const run = (content: string, relativePath = PAGE) =>
  runCheck(hardcodedUserText, { relativePath, content });

describe("hardcoded-user-text", () => {
  it("reads client markup in web, native and ui, not tests or .ts files", () => {
    expect(filterAccepts(hardcodedUserText, PAGE)).toBe(true);
    expect(filterAccepts(hardcodedUserText, "apps/native/components/sign-in.tsx")).toBe(true);
    expect(filterAccepts(hardcodedUserText, "packages/ui/src/components/field.tsx")).toBe(true);
    expect(filterAccepts(hardcodedUserText, "packages/ui-native/src/components/button.tsx")).toBe(
      true,
    );
    expect(filterAccepts(hardcodedUserText, "apps/web/src/utils/orpc.ts")).toBe(false);
    expect(filterAccepts(hardcodedUserText, "apps/web/src/components/bot-face.test.tsx")).toBe(
      false,
    );
    expect(filterAccepts(hardcodedUserText, "apps/server/src/index.ts")).toBe(false);
  });

  it("refuses a literal a native control shows or says, and takes a translated one", () => {
    const native = (content: string) =>
      messages(run(content, "packages/ui-native/src/components/button.tsx"));
    expect(
      native('export const A = () => <Text accessibilityLabel={label}>{t("common.close")}</Text>;'),
    ).toEqual([]);
    expect(
      native('export const A = () => <Text accessibilityLabel="Close">Close</Text>;'),
    ).toHaveLength(2);
  });

  it("treats only text with a letter as words", () => {
    expect(hasWords("Send")).toBe(true);
    expect(hasWords("Gönder")).toBe(true);
    expect(hasWords("  ·  ")).toBe(false);
    expect(hasWords("42 / 7%")).toBe(false);
    expect(hasWords("&nbsp;")).toBe(false);
  });

  it("allows translated text, punctuation, numbers and non-user-facing attributes", () => {
    const violations = run(`
      import { useTranslation } from "@novogent/i18n";
      export function Composer({ name, count }: { name: string; count: number }) {
        const { t } = useTranslation();
        return (
          <form className="flex items-end gap-2" data-state="idle">
            <h1 className="sr-only">{t("chat.heading", { name })}</h1>
            <textarea placeholder={t("chat.placeholder", { name })} enterKeyHint="send" />
            <button type="submit" aria-label={t("chat.send")} title={t("chat.send")}>
              {count} · {"/"} {" "}
            </button>
            <img alt="" src="/face.png" />
          </form>
        );
      }
    `);
    expect(violations).toEqual([]);
  });

  it("refuses JSX text, user-facing attributes, conditionals and fallbacks", () => {
    const violations = run(`
      export function SignIn({ pending, bot }: { pending: boolean; bot: { description?: string } }) {
        return (
          <div>
            <h1>Welcome Back</h1>
            <input placeholder="email@example.com" aria-label={"Email"} />
            <button title={pending ? "Submitting..." : "Sign In"}>{pending ? "Wait" : "Go"}</button>
            <p>{bot.description ?? "No description"}</p>
            <span className="sr-only">Toggle theme</span>
          </div>
        );
      }
    `);
    expect(messages(violations)).toEqual([
      'Literal text "Welcome Back" in JSX text.',
      'Literal text "email@example.com" in the "placeholder" attribute.',
      'Literal text "Email" in the "aria-label" attribute.',
      'Literal text "Submitting..." in the "title" attribute.',
      'Literal text "Sign In" in the "title" attribute.',
      'Literal text "Wait" in rendered JSX.',
      'Literal text "Go" in rendered JSX.',
      'Literal text "No description" in rendered JSX.',
      'Literal text "Toggle theme" in JSX text.',
    ]);
  });

  it("refuses Expo Router options, toasts and text-named defaults", () => {
    const violations = run(
      `
      import { toast } from "sonner";
      export function Layout({ emptyMessage = "Nothing here" }: { emptyMessage?: string }) {
        toast.success("Sign in successful");
        return <Tabs.Screen name="index" options={{ title: "Home", headerShown: false }} />;
      }
    `,
      "apps/native/app/(drawer)/(tabs)/_layout.tsx",
    );
    expect(messages(violations)).toEqual([
      'Literal text "Nothing here" in the default of "emptyMessage".',
      'Literal text "Sign in successful" in a toast message.',
      'Literal text "Home" in the "title" option.',
    ]);
  });
});
