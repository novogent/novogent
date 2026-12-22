import { describe, expect, it } from "vitest";

import { readerClockBypass } from "../../../src/checks/reader-clock-bypass";
import { messages, runCheck } from "../../helpers/run-check";

const check = (content: string) =>
  messages(
    runCheck(readerClockBypass, { relativePath: "apps/web/src/components/row.tsx", content }),
  );

describe("reader-clock-bypass", () => {
  it("allows a named zone and UTC fields, and leaves the clock itself alone", () => {
    expect(
      check(
        `new Intl.DateTimeFormat("en", { day: "numeric", timeZone: "UTC" }).format(at);
         at.toLocaleTimeString("en", { hour: "numeric", timeZone });
         at.getUTCDay();
         new Intl.NumberFormat("en").format(1);`,
      ),
    ).toEqual([]);
    expect(readerClockBypass.fileFilter?.("packages/core/src/reader-clock.ts")).toBe(false);
  });

  it("refuses a format without a zone and the local fields and strings of a date", () => {
    expect(
      check(
        `new Intl.DateTimeFormat("en", { day: "numeric" }).format(at);
         Intl.DateTimeFormat().resolvedOptions();
         at.toLocaleDateString("en");
         new Date().setHours(0, 0, 0, 0);
         at.toDateString();`,
      ),
    ).toHaveLength(5);
  });
});
