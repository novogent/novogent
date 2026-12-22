import type { AppRouterClient } from "@novogent/api/routers/index";

import { followLive } from "../live-feed.ts";
import { useCompanyTicks } from "./ticks.ts";

/**
 * Calls `onChange` with a collection of the app each time its records change, and with null when
 * the live stream opens again, since any of them may have changed while it was down.
 */
export function followAppRecords(
  client: AppRouterClient,
  app: string,
  onChange: (collection: string | null) => void,
): () => void {
  return followLive(client, (signal, replayed) => {
    if (replayed) return;
    if (signal.type === "open") onChange(null);
    else if (signal.type === "appRecords" && signal.app === app) onChange(signal.collection);
  });
}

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
