import type { useAccessStatus } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { EmptyState, ListSkeleton, Loaded, LoadError } from "@novogent/ui-native/components/states";
import type { ComponentProps, ReactNode } from "react";

type Status<T> = ComponentProps<typeof Loaded<T>>["query"];

/** Stands where an owner's part would while it is not known whether the person is one. */
export function AccessUnread({ retry }: { retry: () => void }) {
  const { t } = useTranslation();
  return <LoadError message={t("common.loadFailed")} onRetry={retry} />;
}

type Access = ReturnType<typeof useAccessStatus>;

/** What only the owner reads: a note for anyone else, and a retry while that is not known. */
export function OwnerGate({ access, children }: { access: Access; children: ReactNode }) {
  const { t } = useTranslation();
  if (access.isPending) return <ListSkeleton />;
  if (access.unread) return <AccessUnread retry={access.retry} />;
  if (!access.owner) return <EmptyState title={t("common.ownerOnly")} />;
  return children;
}

/** A settings page only the owner reads, with `status` once it is in. */
export function OwnerOnly<T>({
  access,
  status,
  children,
}: {
  access: Access;
  status: Status<T>;
  children: (data: T) => ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <OwnerGate access={access}>
      <Loaded query={status} failed={t("settings.loadError")}>
        {children}
      </Loaded>
    </OwnerGate>
  );
}
