import type { AppRouterClient } from "@novogent/api/routers/index";
import type { ScorecardLine } from "@novogent/api/schemas/reports";

import { countsUp } from "./goals.ts";
import { useCompanyTicks } from "./ticks.ts";

/** Calls `onChange` whenever a Bot publishes a report. */
export function useReportTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "reports", onChange });
}

/**
 * A scorecard line's value as a share of its target: 1 at the target, above 1 past it. Null before
 * the week has a value, for a target of zero and for a goal that a percent would misread.
 */
export function scorecardShare(
  line: Pick<ScorecardLine, "thisWeek" | "target" | "kind">,
): number | null {
  if (!line.thisWeek || line.target === 0 || !countsUp(line)) return null;
  return line.thisWeek.value / line.target;
}
