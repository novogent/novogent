import { cn } from "@novogent/ui/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";

import { ListSkeleton } from "./states";

/** A page waits this long for its first answers, so one slow part does not hold back the rest. */
const WAIT_MS = 1500;
/** An answer often asks the next question, which starts a moment later. */
const QUIET_MS = 60;

/** Whether the first answers of what is on screen are in, or have been waited for long enough. */
function useSettled(): boolean {
  const queryClient = useQueryClient();
  const [settled, setSettled] = useState(false);
  // The parts below start their questions in effects that run before this one, the page around it in
  // effects that run after, so a page with nothing asked yet is looked at again once those ran.
  useEffect(() => {
    if (settled) return;
    const asking = () =>
      queryClient.isFetching({
        predicate: (query) => query.state.data === undefined && query.getObserversCount() > 0,
      }) > 0;
    const done = () => setSettled(true);
    let gone = false;
    queueMicrotask(() => {
      if (!gone && !asking()) done();
    });
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const limit = setTimeout(done, WAIT_MS);
    const stop = queryClient.getQueryCache().subscribe(() => {
      clearTimeout(quiet);
      quiet = asking() ? undefined : setTimeout(done, QUIET_MS);
    });
    return () => {
      gone = true;
      stop();
      clearTimeout(limit);
      clearTimeout(quiet);
    };
  }, [queryClient, settled]);
  return settled;
}

/**
 * The parts of a page that each load their own data, shown together: a part that arrived after the
 * ones under it would push them down while the person reads or presses.
 */
export function Settled({ className, children }: { className?: string; children: ReactNode }) {
  const settled = useSettled();
  return (
    <div className="relative">
      {settled ? null : (
        <div className="absolute inset-x-0 top-0">
          <ListSkeleton rows={4} />
        </div>
      )}
      <div className={cn(className, settled ? null : "invisible")}>{children}</div>
    </div>
  );
}
