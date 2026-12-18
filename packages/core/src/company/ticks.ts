import type { AppRouterClient } from "@novogent/api/routers/index";
import type { CompanyChange } from "@novogent/api/schemas/company";
import { useEffect, useRef } from "react";

import { followLive } from "../live-feed.ts";

export type CompanyTopic = CompanyChange["topic"];

/**
 * Calls `onChange` whenever a company record of `topic` changes, and each time the live stream
 * opens again, since anything may have changed while it was down.
 */
export function useCompanyTicks({
  client,
  topic,
  onChange,
}: {
  client: AppRouterClient;
  topic: CompanyTopic;
  onChange: () => void;
}): void {
  const latest = useRef(onChange);
  latest.current = onChange;
  useEffect(
    () =>
      followLive(client, (signal, replayed) => {
        if (replayed) return;
        if (signal.type === "open" || (signal.type === "company" && signal.topic === topic))
          latest.current();
      }),
    [client, topic],
  );
}
