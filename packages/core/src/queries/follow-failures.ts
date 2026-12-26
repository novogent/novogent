import { onlineManager, type Query, type QueryClient } from "@tanstack/react-query";

import { isRefusal } from "./client.ts";

/**
 * Whether every screen part reading the query shows its failure itself. A query's own `meta` is
 * the last reader's alone, and the shell reads several of the queries a page depends on.
 */
function shownByReaders(query: Query): boolean {
  const readers = query.observers.filter(({ options }) => options.enabled !== false);
  if (readers.length === 0) return Boolean(query.meta?.ownErrorState);
  return readers.every(({ options }) => options.meta?.ownErrorState);
}

/** What failed: a part of the page with nothing to show, or the refresh of what it shows. */
export type QueryFailure = { what: "load" | "refresh"; id: string; retry: () => void };

/**
 * Follows the failures of a query client's queries that no screen part shows itself. Several
 * queries fall behind together when the server is out of reach, and those a page repeats fail again
 * each time, so a failed refresh is told once until all of them are read again.
 */
export function followQueryFailures(
  queryClient: QueryClient,
  tell: (failure: QueryFailure) => void,
): () => void {
  const behind = new Set<string>();
  const cache = queryClient.getQueryCache();
  return cache.subscribe((event) => {
    const { query } = event;
    if (event.type !== "updated") return;
    if (event.action.type === "success") behind.delete(query.queryHash);
    if (event.action.type !== "error") return;
    // Trying again does not change what the person may see or what is gone.
    if (isRefusal(event.action.error)) {
      behind.delete(query.queryHash);
      return;
    }
    if (query.state.data === undefined) {
      if (shownByReaders(query)) return;
      tell({
        what: "load",
        id: query.queryHash,
        retry: () => void queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true }),
      });
      return;
    }
    // Offline, a page that already shows its data has lost nothing worth a message, and nobody
    // looks at what no screen reads.
    if (!onlineManager.isOnline() || !query.isActive()) return;
    // A read that is not tried again even once is an extra its screen does without.
    if (query.options.retry === false && shownByReaders(query)) return;
    // One whose page was left is read again when it opens, and holds nothing back until then.
    for (const hash of behind) if (!cache.get(hash)?.isActive()) behind.delete(hash);
    const told = behind.size > 0;
    behind.add(query.queryHash);
    if (told) return;
    tell({
      what: "refresh",
      id: "refresh-failed",
      retry: () => {
        const again = new Set(behind);
        behind.clear();
        void queryClient.invalidateQueries({
          predicate: ({ queryHash }) => again.has(queryHash),
        });
      },
    });
  });
}
