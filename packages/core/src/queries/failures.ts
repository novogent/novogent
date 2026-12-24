import { useTranslation } from "@novogent/i18n";
import { onlineManager, useQueryClient, type Query } from "@tanstack/react-query";
import { useEffect } from "react";

import type { Notice } from "./api.ts";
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

/**
 * Tells that a query failed, with Try again, unless its screen shows its own error state
 * (`meta: { ownErrorState: true }`). The error's own text stays out: it is the server's, in English.
 * `id` is the same for one query, so its second failure takes the place of the first.
 */
export function useQueryFailures(tell: (notice: Notice & { id: string }) => void): void {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  useEffect(
    () =>
      queryClient.getQueryCache().subscribe((event) => {
        if (event.type !== "updated" || event.action.type !== "error") return;
        const { query } = event;
        if (shownByReaders(query)) return;
        // Trying again does not change what the person may see or what is gone.
        if (isRefusal(event.action.error)) return;
        // Offline, a page that already shows its data has lost nothing worth a message.
        if (query.state.data !== undefined && !onlineManager.isOnline()) return;
        tell({
          id: query.queryHash,
          tone: "error",
          text: t("common.loadFailed"),
          action: {
            label: t("common.retry"),
            onPress: () =>
              void queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true }),
          },
        });
      }),
    [queryClient, t, tell],
  );
}
