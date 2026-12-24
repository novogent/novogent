import { describe, expect, it } from "vitest";

import { designTokenBypass } from "../../../src/checks/design-token-bypass";
import { filterAccepts, messages, runCheck } from "../../helpers/run-check";

describe("design-token-bypass", () => {
  it("reads client TypeScript and CSS, not the token owners", () => {
    expect(filterAccepts(designTokenBypass, "apps/web/src/components/bot-face.tsx")).toBe(true);
    expect(filterAccepts(designTokenBypass, "apps/web/src/components/bot-face.css")).toBe(true);
    expect(filterAccepts(designTokenBypass, "packages/ui/src/components/button.tsx")).toBe(true);
    expect(filterAccepts(designTokenBypass, "apps/native/components/sign-in.tsx")).toBe(true);
    expect(filterAccepts(designTokenBypass, "packages/ui-native/src/components/button.tsx")).toBe(
      true,
    );
    expect(filterAccepts(designTokenBypass, "packages/tokens/src/index.ts")).toBe(false);
    expect(filterAccepts(designTokenBypass, "packages/tokens/src/tokens.css")).toBe(false);
    expect(filterAccepts(designTokenBypass, "packages/ui/src/styles/globals.css")).toBe(true);
    expect(filterAccepts(designTokenBypass, "apps/server/src/index.ts")).toBe(false);
  });

  it("allows token classes, custom properties and colour mixing of tokens", () => {
    const violations = runCheck(designTokenBypass, {
      relativePath: "apps/web/src/routes/_auth/index.tsx",
      content: `
        import "./index.css";
        export const Row = ({ hue }: { hue: number }) => (
          <a href="#main" className="bg-card text-ink-2 hover:bg-[color-mix(in_oklch,var(--muted),var(--foreground)_5%)]"
             style={{ "--ng-bot-hue": hue, color: "var(--ng-ink-1)" } as object}>
            Issue 12
          </a>
        );
      `,
    });
    expect(violations).toEqual([]);
  });

  it("reads the colours of a native control, given as classes or as values", () => {
    const native = (content: string) =>
      messages(
        runCheck(designTokenBypass, {
          relativePath: "packages/ui-native/src/components/button.tsx",
          content,
        }),
      );
    expect(
      native('export const A = () => <Switch className="bg-accent" thumbColor={String(thumb)} />;'),
    ).toEqual([]);
    expect(native('export const A = () => <Switch thumbColor="#ffffff" />;')).toEqual([
      'Raw colour "#ffffff" bypasses the design tokens.',
    ]);
  });

  it("refuses palette utilities and raw colours in TypeScript", () => {
    const violations = runCheck(designTokenBypass, {
      relativePath: "apps/web/src/components/sign-in-form.tsx",
      content: `
        export const Error = ({ h }: { h: number }) => (
          <p className="text-red-500 dark:bg-zinc-900 bg-black/50" style={{ color: "#16a34a", background: \`oklch(0.78 0.02 \${h})\` }} />
        );
      `,
    });
    expect(messages(violations)).toEqual([
      'Palette utility "text-red-500" bypasses the design tokens.',
      'Palette utility "bg-zinc-900" bypasses the design tokens.',
      'Palette utility "bg-black" bypasses the design tokens.',
      'Raw colour "#16a34a" bypasses the design tokens.',
      'Raw colour "oklch(" bypasses the design tokens.',
    ]);
  });

  it("refuses raw colours in client CSS and ignores comments", () => {
    const violations = runCheck(designTokenBypass, {
      relativePath: "apps/web/src/components/bot-face.css",
      content: [
        "/* was #ffffff before the tokens */",
        ".ng-face { color: var(--ng-ink-1); }",
        ".ng-face-eye { fill: rgb(10 10 10); stroke: #000; }",
      ].join("\n"),
    });
    expect(violations.map((v) => [v.line, v.column, v.message])).toEqual([
      [3, 22, 'Raw colour "rgb(" bypasses the design tokens.'],
      [3, 45, 'Raw colour "#000" bypasses the design tokens.'],
    ]);
  });
});
