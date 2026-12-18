import { useTranslation } from "@novogent/i18n";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { EmptyState, ListSkeleton, Loaded } from "@/components/states";

/** A settings page only the owner reads: a read-only note for anyone else, else `status` once in. */
export function OwnerOnly<T>({
  access,
  status,
  children,
}: {
  access: { isPending: boolean; data: { superadmin: boolean } | undefined };
  status: UseQueryResult<T>;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation();
  if (access.isPending) return <ListSkeleton />;
  if (access.data?.superadmin !== true) return <EmptyState>{t("settings.readOnly")}</EmptyState>;
  return (
    <Loaded query={status} failed={t("settings.loadError")}>
      {children}
    </Loaded>
  );
}
