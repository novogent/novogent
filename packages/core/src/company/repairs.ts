import type { AppRouterClient } from "@novogent/api/routers/index";

import { useCompanyTicks } from "./ticks.ts";

/** Calls `onChange` whenever something needs a repair or works again, or a routine starts or stops waiting. */
export function useRepairTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "repairs", onChange });
}
