import { appPagePathSchema } from "@novogent/api/schemas/apps";
import { usePointing } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { Info } from "lucide-react";

import { AppComments } from "@/components/apps/app-comments";
import { AppFrame } from "@/components/apps/app-frame";
import { AppPages } from "@/components/apps/app-pages";
import { AppVersions, EarlierVersion, useShownVersion } from "@/components/apps/versions";
import { PointButton } from "@/components/marks/pointing";
import { Page } from "@/components/page";
import { useShell } from "@/components/shell/shell-context";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/apps/$app")({
  component: AppScreen,
});

/**
 * A company app the rail opens (ADR-028): its page fills the island under its title, with the way
 * to what it is, who published it and what went wrong in it at the title's end. The same screen
 * holds every page of the app (`/apps/<name>/<page>`); an address that names no page opens its home.
 * Under 900 px, where no rail stands beside it, the pages the app lists are pills over its frame.
 */
function AppScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { app: name } = Route.useParams();
  const splat = useParams({ strict: false })._splat ?? "";
  const page = appPagePathSchema.safeParse(splat.replace(/\/+$/, "")).data ?? "";
  const list = useQuery({ ...orpc.apps.list.queryOptions(), meta: { ownErrorState: true } });
  const app = list.data?.find((entry) => entry.name === name);
  const { earlier, show } = useShownVersion(app);
  const pointing = usePointing();
  const { roster } = useShell();
  // Whether comments surround the app hangs on the roster, and an app drawn before it would load twice.
  const waits = list.isPending || (roster.status === "loading" && roster.rows.length === 0);
  const about = app ? t("apps.about", { app: app.title }) : "";
  return (
    <AppComments app={app?.access.opens ? app : undefined} page={page}>
      {(waiting) => (
        <Page
          title={app?.title ?? t("apps.title")}
          back={{ to: "/company/apps" }}
          width="full"
          fill
          actions={
            app ? (
              <>
                {app.access.opens ? (
                  <>
                    <PointButton pointing={pointing} look="bar" />
                    <AppVersions app={app} earlier={earlier} onShow={show} size="lg" />
                  </>
                ) : null}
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
              </>
            ) : null
          }
        >
          {waits ? (
            <ListSkeleton label={t("common.loading")} rows={3} />
          ) : list.isError ? (
            <LoadError message={t("apps.loadError")} onRetry={() => void list.refetch()} />
          ) : app && !app.access.opens ? (
            <EmptyState id="app-closed" title={t("apps.closed.title")}>
              {t("apps.closed.body")}
            </EmptyState>
          ) : app ? (
            <>
              <AppPages
                app={app}
                page={page}
                onPage={(next) =>
                  void (next
                    ? navigate({ to: "/apps/$app/$", params: { app: app.name, _splat: next } })
                    : navigate({ to: "/apps/$app", params: { app: app.name } }))
                }
                className="mb-3 flex-none min-[900px]:hidden"
              />
              {earlier ? (
                <div className="mb-3 flex-none">
                  <EarlierVersion app={app} version={earlier} onNewest={() => show(null)} />
                </div>
              ) : null}
              <AppFrame
                app={app}
                page={page}
                earlier={earlier}
                pointing={pointing}
                className="flex-1"
              />
              {waiting}
            </>
          ) : (
            <EmptyState id="app-missing" title={t("apps.missing.title")}>
              {t("apps.missing.body")}
            </EmptyState>
          )}
        </Page>
      )}
    </AppComments>
  );
}
