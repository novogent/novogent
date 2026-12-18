import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

/** Asks again every 2 s while Hermes still runs an install in the background. */
export const whileRunning = (query: { state: { data?: { state: string } | undefined } }) =>
  query.state.data?.state === "running" ? 2_000 : false;

/** Refreshes what an install changes once Hermes reports it done. */
export function useRefreshWhenDone(state: string | undefined, keys: QueryKey[]): void {
  const queryClient = useQueryClient();
  // The keys are rebuilt each render; only the move to "done" refreshes them.
  const latest = useRef(keys);
  latest.current = keys;
  useEffect(() => {
    if (state !== "done") return;
    for (const queryKey of latest.current) void queryClient.invalidateQueries({ queryKey });
  }, [state, queryClient]);
}
