import type { AppRouterClient } from "@novogent/api/routers/index";

import { useCompanyTicks } from "./ticks.ts";

/** Calls `onChange` whenever a view a reply draws with is registered, changed or removed. */
export function useViewTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "views", onChange });
}
