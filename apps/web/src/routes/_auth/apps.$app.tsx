import { appPagePathSchema } from "@novogent/api/schemas/apps";
import { useTranslation } from "@novogent/i18n";
import { iconButtonVariants } from "@novogent/ui/components/button";
import { FilterPills } from "@novogent/ui/components/filter-pills";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate, useParams } from "@tanstack/react-router";
import { Info } from "lucide-react";

import { AppFrame } from "@/components/apps/app-frame";
import { AppVersions, EarlierVersion, useShownVersion } from "@/components/apps/versions";
import { Page } from "@/components/page";
import { railAppPage } from "@/components/shell/rail-pages";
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
  const about = app ? t("apps.about", { app: app.title }) : "";
  return (
    <Page
      title={app?.title ?? t("apps.title")}
      back={{ to: "/company/apps" }}
      width="full"
      fill
      actions={
        app ? (
          <>
            {app.access.opens ? (
              <AppVersions app={app} earlier={earlier} onShow={show} size="lg" />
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
      {list.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : list.isError ? (
        <LoadError message={t("apps.loadError")} onRetry={() => void list.refetch()} />
      ) : app && !app.access.opens ? (
        <EmptyState id="app-closed" title={t("apps.closed.title")}>
          {t("apps.closed.body")}
        </EmptyState>
      ) : app ? (
        <>
          {app.pages.length > 0 ? (
            <FilterPills
              label={t("apps.pages", { app: app.title })}
              value={railAppPage(app.pages, page) ?? ""}
              options={[
                { value: "", label: app.title },
                ...app.pages.map((each) => ({ value: each.path, label: each.title })),
              ]}
              reset={null}
              onChange={(next) =>
                void (next
                  ? navigate({ to: "/apps/$app/$", params: { app: app.name, _splat: next } })
                  : navigate({ to: "/apps/$app", params: { app: app.name } }))
              }
              className="mb-3 flex-none min-[900px]:hidden"
            />
          ) : null}
          {earlier ? (
            <div className="mb-3 flex-none">
              <EarlierVersion app={app} version={earlier} onNewest={() => show(null)} />
            </div>
          ) : null}
          <AppFrame app={app} page={page} earlier={earlier} className="flex-1" />
        </>
      ) : (
        <EmptyState id="app-missing" title={t("apps.missing.title")}>
          {t("apps.missing.body")}
        </EmptyState>
      )}
    </Page>
  );
}
