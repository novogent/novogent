import { useTranslation } from "@novogent/i18n";
import { useQueryClient, type Query } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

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
 * Says in a toast that a query failed, with Try again, unless its screen shows its own error state
 * (`meta: { ownErrorState: true }`). The error's own text stays out: it is the server's, in English.
 */
export function QueryErrors(): null {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  useEffect(
    () =>
      queryClient.getQueryCache().subscribe((event) => {
        if (event.type !== "updated" || event.action.type !== "error") return;
        const { query } = event;
        if (shownByReaders(query)) return;
        toast.error(t("common.loadFailed"), {
          id: query.queryHash,
          action: {
            label: t("common.retry"),
            onClick: () =>
              void queryClient.invalidateQueries({ queryKey: query.queryKey, exact: true }),
          },
        });
      }),
    [queryClient, t],
  );
  return null;
}
