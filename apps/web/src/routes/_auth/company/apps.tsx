import type { AppSummary } from "@novogent/api/schemas/apps";
import { useTranslation } from "@novogent/i18n";
import { Button, buttonVariants, IconButton } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { AppIcon } from "@/components/apps/app-icon";
import { AppDetail, AppList } from "@/components/apps/manage";
import { RecentChanges } from "@/components/company/changes";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

const nameIn = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);

export const Route = createFileRoute("/_auth/company/apps")({
  validateSearch: (search: Record<string, unknown>): { app?: string } => ({
    app: nameIn(search.app),
  }),
  component: AppsScreen,
});

const SUBJECTS = ["app", "appAudience", "appRecord", "appUpload"] as const;

/**
 * The company's apps (ADR-028): what Bots published, where each comes from, what it may reach and
 * keep and what went wrong in it. The wide frame shows the list beside the open app (the first until
 * another is chosen) and the apps' recent changes under it; a phone shows the list, and an app as a
 * page of its own. Removing asks nothing: the change log brings the app back.
 */
function AppsScreen() {
  const { t } = useTranslation();
  const wide = useWide();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const list = useQuery({ ...orpc.apps.list.queryOptions(), meta: { ownErrorState: true } });
  const apps = list.data ?? [];
  const named = apps.find((app) => app.name === search.app);
  const open = wide ? (named ?? apps[0]) : named;
  const remove = useMutation({
    mutationFn: (app: AppSummary) => client.apps.remove({ name: app.name }),
    onSuccess: (next, app) => {
      queryClient.setQueryData(orpc.apps.list.queryKey(), next);
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      toast(t("apps.removed", { app: app.title }));
      void navigate({ search: {}, replace: true });
    },
    onError: () => toast.error(t("apps.removeFailed")),
  });

  const openLink = (app: AppSummary) =>
    app.access.opens ? (
      <Link
        to="/apps/$app"
        params={{ app: app.name }}
        data-action="open-app"
        className={buttonVariants({ variant: "primary" })}
      >
        <ArrowUpRight aria-hidden />
        {t("apps.open")}
      </Link>
    ) : null;

  // A phone opens an app's facts as their own page, with Open beside the title and Remove in its bar.
  if (!wide && open) {
    return (
      <Page
        title={open.title}
        intro={open.description || undefined}
        back={{ to: "/company/apps" }}
        aside={openLink(open)}
        actions={
          open.access.removes ? (
            <IconButton
              variant="raised"
              label={t("apps.remove")}
              data-action="remove-app"
              disabled={remove.isPending}
              onClick={() => remove.mutate(open)}
            >
              <Trash2 aria-hidden />
            </IconButton>
          ) : null
        }
      >
        <AppDetail app={open} />
      </Page>
    );
  }

  return (
    <Page
      title={t("apps.title")}
      intro={t("apps.intro")}
      back={{ to: "/company" }}
      width={wide ? "wide" : "column"}
    >
      {list.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : list.isError ? (
        <LoadError message={t("apps.loadError")} onRetry={() => void list.refetch()} />
      ) : apps.length === 0 ? (
        <EmptyState id="apps-empty" title={t("apps.empty.title")}>
          {t("apps.empty.body")}
        </EmptyState>
      ) : wide && open ? (
        <div className="grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-4 min-[1200px]:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <AppList apps={apps} current={open.name} />
            <RecentChanges
              id="apps-changes"
              title={t("apps.recentChanges")}
              link={t("company.changes.title")}
              subjects={SUBJECTS}
              footLink={false}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-start justify-between gap-3 px-1">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-elevated text-ink shadow-card">
                  <AppIcon mask={open.iconMask} className="size-5" />
                </span>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <h2 className="truncate font-heading text-title">{open.title}</h2>
                  {open.description ? (
                    <p className="text-subhead text-pretty text-ink-2">{open.description}</p>
                  ) : null}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {open.access.removes ? (
                  <Button
                    variant="quiet"
                    size="sm"
                    data-action="remove-app"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(open)}
                    icon={<Trash2 aria-hidden />}
                  >
                    {t("apps.remove")}
                  </Button>
                ) : null}
                {openLink(open)}
              </div>
            </div>
            <AppDetail app={open} />
          </div>
        </div>
      ) : (
        <AppList apps={apps} current={null} />
      )}
    </Page>
  );
}
