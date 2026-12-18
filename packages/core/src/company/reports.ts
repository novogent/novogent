import type { AppRouterClient } from "@novogent/api/routers/index";
import type { ScorecardLine } from "@novogent/api/schemas/reports";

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
 * A scorecard line's value as a share of its target: 1 at the target, above 1 past it (a goal may
 * aim to bring a number down). Null before the week has a value, and for a target of zero.
 */
export function scorecardShare(line: Pick<ScorecardLine, "thisWeek" | "target">): number | null {
  if (!line.thisWeek || line.target === 0) return null;
  return line.thisWeek.value / line.target;
}
