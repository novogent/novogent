import { shouldWelcome } from "@novogent/core";
import type { QueryClient } from "@tanstack/react-query";

import { readWelcomeMemory, setupQuery } from "./setup";

/** How long opening the home waits on Hermes before it shows the app and asks again later. */
const GATE_WAIT_MS = 2500;

/**
 * Whether opening the home should go to the welcome: an installation still waiting for its model
 * or first Bot, unless this browser skipped those steps. A slow or unreachable Hermes never holds
 * the home; the last answer this tab read decides, else nothing does.
 */
export async function welcomeFirst(queryClient: QueryClient): Promise<boolean> {
  const options = setupQuery();
  const cached = queryClient.getQueryData(options.queryKey);
  const fresh = await Promise.race([
    queryClient.fetchQuery(options).catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(resolve, GATE_WAIT_MS)),
  ]);
  const state = fresh ?? cached;
  return state ? shouldWelcome(state, readWelcomeMemory()) : false;
}
