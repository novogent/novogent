import { describe, expect, it } from "vitest";

import { physicalDirection } from "../../../src/checks/physical-direction";
import { filterAccepts, messages, runCheck } from "../../helpers/run-check";

const check = (classes: string) =>
  messages(
    runCheck(physicalDirection, {
      relativePath: "apps/web/src/components/row.tsx",
      content: `export const Row = () => <li className="${classes}">right-hand man</li>;`,
    }),
  );

describe("physical-direction", () => {
  it("reads the phone app and its controls too", () => {
    expect(filterAccepts(physicalDirection, "packages/ui-native/src/components/button.tsx")).toBe(
      true,
    );
    expect(filterAccepts(physicalDirection, "apps/native/app/index.tsx")).toBe(true);
    expect(filterAccepts(physicalDirection, "apps/server/src/index.ts")).toBe(false);
  });

  it("allows logical sides, centres, device insets and a list that states both directions", () => {
    expect(
      check(
        "ps-3 -me-1 start-0 rounded-ee-sm text-start left-1/2 pl-[env(safe-area-inset-left)] origin-top-left",
      ),
    ).toEqual([]);
    expect(check("left-0.5 rtl:right-0.5 rtl:left-auto")).toEqual([]);
  });

  it("refuses a physical side behind any variant and a second flip of an arrow", () => {
    expect(
      check("min-[900px]:pl-9 -mr-1 @min-[34rem]:pointer-coarse:right-2 text-left"),
    ).toHaveLength(4);
    expect(check("size-4 rtl:-scale-x-100")).toEqual([
      '"rtl:-scale-x-100" flips an arrow the shared rule already flips.',
    ]);
  });
});
