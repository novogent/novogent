import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { orpc } from "@/utils/orpc";

/**
 * Hermes answers from its cached model lists at once and refreshes one older than an hour in the
 * background; until then it leaves out the models only a fresh account check lists, such as a
 * ChatGPT plan's newest. Reading again this long after the first answer picks them up.
 */
const FOLLOW_UPS_MS = [1500, 4000];

/**
 * A Bot's model options for a picker while it is open, read again shortly after the first answer
 * so the models Hermes was still confirming join the same list instead of the next opening's.
 */
export function usePickerOptions(botId: string, open = true) {
  const options = useQuery({
    ...orpc.models.options.queryOptions({ input: { botId } }),
    enabled: open,
    meta: { ownErrorState: true },
    retry: 1,
  });
  const answered = options.data !== undefined;
  const { refetch } = options;
  useEffect(() => {
    if (!open || !answered) return;
    const timers = FOLLOW_UPS_MS.map((ms) =>
      setTimeout(() => void refetch({ cancelRefetch: false }), ms),
    );
    return () => {
      for (const timer of timers) clearTimeout(timer);
    };
  }, [open, answered, refetch]);
  return options;
}

/** Hermes trusts a cached model list for an hour; reading it this often keeps it inside that hour. */
const WARM_EVERY_MS = 30 * 60_000;

/**
 * Keeps a Bot's model list fresh in Hermes while a screen that opens its picker is shown, so the
 * picker opens on the full list. The interval pauses while the window is hidden, and a return
 * after it reads again. Nothing renders from this read, so it never re-renders the screen.
 */
export function useWarmPickerOptions(botId: string) {
  useQuery({
    ...orpc.models.options.queryOptions({ input: { botId } }),
    staleTime: WARM_EVERY_MS,
    refetchInterval: WARM_EVERY_MS,
    meta: { ownErrorState: true },
    retry: false,
  });
}
