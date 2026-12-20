import type { AppRouterClient } from "@novogent/api/routers/index";

import { useCompanyTicks } from "./ticks.ts";

/** Calls `onChange` whenever a company app is published, removed or put back by an undo. */
export function useAppTicks({
  client,
  onChange,
}: {
  client: AppRouterClient;
  onChange: () => void;
}): void {
  useCompanyTicks({ client, topic: "apps", onChange });
}
