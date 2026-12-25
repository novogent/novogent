import type { AppRouterClient } from "@novogent/api/routers/index";

import { useCompanyTicks } from "./ticks.ts";

/** Calls `onChange` whenever the company's list of data, or a dataset's state, changes. */
export function useDataTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "data", onChange });
}
