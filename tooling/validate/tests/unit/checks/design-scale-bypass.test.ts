import { describe, expect, it } from "vitest";

import { designScaleBypass } from "../../../src/checks/design-scale-bypass";
import { filterAccepts, messages, runCheck } from "../../helpers/run-check";

describe("design-scale-bypass", () => {
  it("reads client TypeScript, not the token owners or the server", () => {
    expect(filterAccepts(designScaleBypass, "apps/web/src/components/page.tsx")).toBe(true);
    expect(filterAccepts(designScaleBypass, "packages/ui/src/components/button.tsx")).toBe(true);
    expect(filterAccepts(designScaleBypass, "packages/ui-native/src/components/button.tsx")).toBe(
      true,
    );
    expect(filterAccepts(designScaleBypass, "apps/native/app/index.tsx")).toBe(true);
    expect(filterAccepts(designScaleBypass, "packages/tokens/src/index.ts")).toBe(false);
    expect(filterAccepts(designScaleBypass, "apps/server/src/index.ts")).toBe(false);
  });

  it("allows the scales, arbitrary values the scales do not cover and em sizes", () => {
    const violations = runCheck(designScaleBypass, {
      relativePath: "apps/web/src/components/row.tsx",
      content: `
        export const Row = () => (
          <li className="rounded-xl rounded-br-sm rounded-[inherit] rounded-face text-large text-[0.875em] tracking-code shadow-float not-first:hairline-t ring-[0.5px] ring-line-strong max-w-[45%] bg-accent text-accent-ink shadow-card">
            Row
          </li>
        );
      `,
    });
    expect(violations).toEqual([]);
  });

  it("refuses values off the radius, type, tracking and elevation scales and scaffold colours", () => {
    const violations = runCheck(designScaleBypass, {
      relativePath: "apps/web/src/components/card.tsx",
      content: `
        export const Card = () => (
          <div className="rounded-[18px] min-[900px]:rounded-t-[28px] text-[13px] md:text-xs tracking-[-0.02em] shadow-md shadow-[inset_0_0_0_2px_var(--ng-focus)] bg-muted text-muted-foreground" />
        );
      `,
    });
    expect(messages(violations)).toEqual([
      'Arbitrary radius "rounded-[18px]" steps off the radius scale.',
      'Arbitrary radius "min-[900px]:rounded-t-[28px]" steps off the radius scale.',
      'Text size "text-[13px]" steps off the type scale.',
      'Text size "md:text-xs" steps off the type scale.',
      'Arbitrary letter spacing "tracking-[-0.02em]" overrides the type scale\'s tracking.',
      'Shadow "shadow-md" is not one of Novogent\'s elevations.',
      'Shadow "shadow-[inset_0_0_0_2px_var(--ng-focus)]" is not one of Novogent\'s elevations.',
      '"bg-muted" uses a colour name of the replaced component scaffold.',
      '"text-muted-foreground" uses a colour name of the replaced component scaffold.',
    ]);
  });
});
