import { useTranslation } from "@novogent/i18n";
import { EmptyState, ListSkeleton, Loaded } from "@novogent/ui-native/components/states";
import type { ComponentProps, ReactNode } from "react";

type Status<T> = ComponentProps<typeof Loaded<T>>["query"];

/** A settings page only the owner reads: a read-only note for anyone else, else `status` once in. */
export function OwnerOnly<T>({
  access,
  status,
  children,
}: {
  access: { isPending: boolean; data: { superadmin: boolean } | undefined };
  status: Status<T>;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation();
  if (access.isPending) return <ListSkeleton />;
  if (access.data?.superadmin !== true) return <EmptyState title={t("settings.readOnly")} />;
  return (
    <Loaded query={status} failed={t("settings.loadError")}>
      {children}
    </Loaded>
  );
}
