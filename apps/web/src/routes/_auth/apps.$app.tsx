import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Info } from "lucide-react";

import { AppFrame } from "@/components/apps/app-frame";
import { Page } from "@/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/apps/$app")({
  component: AppScreen,
});

/**
 * A company app the rail opens (ADR-028): its page fills the island under its title, with the way
 * to what it is, who published it and what went wrong in it at the title's end.
 */
function AppScreen() {
  const { t } = useTranslation();
  const { app: name } = Route.useParams();
  const list = useQuery({ ...orpc.apps.list.queryOptions(), meta: { ownErrorState: true } });
  const app = list.data?.find((entry) => entry.name === name);
  const about = app ? t("apps.about", { app: app.title }) : "";
  return (
    <Page
      title={app?.title ?? t("apps.title")}
      back={{ to: "/company/apps" }}
      width="full"
      fill
      actions={
        app ? (
          <Link
            to="/company/apps"
            search={{ app: app.name }}
            aria-label={about}
            title={about}
            data-action="app-about"
            className={iconButtonVariants({ variant: "raised", size: "lg" })}
          >
            <Info aria-hidden />
          </Link>
        ) : null
      }
    >
      {list.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : list.isError ? (
        <LoadError message={t("apps.loadError")} onRetry={() => void list.refetch()} />
      ) : app ? (
        <AppFrame app={app} className="flex-1" />
      ) : (
        <EmptyState id="app-missing" title={t("apps.missing.title")}>
          {t("apps.missing.body")}
        </EmptyState>
      )}
    </Page>
  );
}
