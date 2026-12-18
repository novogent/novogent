import { useTranslation } from "@novogent/i18n";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";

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
        if (query.meta?.ownErrorState) return;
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
