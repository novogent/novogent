import type { ReadyViewEntry } from "@novogent/api/schemas/plans";
import type { ViewSummary } from "@novogent/api/schemas/views";
import { useLanguage, useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { RecentChanges } from "@/components/company/changes";
import { ReadyViewDetail, ReadyViewList, ViewDetail, ViewList } from "@/components/company/views";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

const nameIn = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);

export const Route = createFileRoute("/_auth/company/views")({
  validateSearch: (search: Record<string, unknown>): { view?: string; ready?: string } => ({
    view: nameIn(search.view),
    ready: nameIn(search.ready),
  }),
  component: ViewsScreen,
});

const SUBJECTS = ["view"] as const;

/**
 * The views Bots registered to draw a reply's data (ADR-025), and under them the ready-made ones the
 * company can add. The wide frame shows the lists beside the open view (the first until another is
 * chosen) and the views' recent changes under them; a phone shows the lists, and a view as a page of
 * its own. Adding and removing ask nothing: the change log undoes both, and a removal leaves the
 * replies already drawn as they are.
 */
function ViewsScreen() {
  const { t } = useTranslation();
  const language = useLanguage();
  const wide = useWide();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const list = useQuery({ ...orpc.views.list.queryOptions(), meta: { ownErrorState: true } });
  const views = list.data ?? [];
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  // Every person's replies draw with a view, so only an owner removes one.
  const canRemove = access.data?.superadmin === true;
  const readyMade = useQuery({
    ...orpc.templates.views.queryOptions({ input: { language } }),
    meta: { ownErrorState: true },
  });
  const ready = (readyMade.data ?? []).filter((view) => !view.here);
  const named = views.find((view) => view.name === search.view);
  const offered = ready.find((view) => view.id === search.ready);
  const open = offered ? undefined : wide ? (named ?? views[0]) : named;
  const openReady = offered ?? (wide && list.isSuccess && !open ? ready[0] : undefined);
  const add = useMutation({
    mutationFn: (view: ReadyViewEntry) => client.templates.addView({ id: view.id, language }),
    onSuccess: async (_, view) => {
      await Promise.all(
        [orpc.views.list.key(), orpc.templates.views.key(), orpc.company.audit.key()].map(
          (queryKey) => queryClient.invalidateQueries({ queryKey }),
        ),
      );
      toast.success(t("views.ready.added", { view: view.title }));
      void navigate({ search: { view: view.id }, replace: true });
    },
    onError: (_, view) => toast.error(t("views.ready.addFailed", { view: view.title })),
  });
  const remove = useMutation({
    mutationFn: (view: ViewSummary) => client.views.remove({ name: view.name }),
    onSuccess: (next, view) => {
      queryClient.setQueryData(orpc.views.list.queryKey(), next);
      void queryClient.invalidateQueries({ queryKey: orpc.templates.views.key() });
      void queryClient.invalidateQueries({ queryKey: orpc.company.audit.key() });
      toast(t("views.removed", { view: view.title }));
      void navigate({ search: {}, replace: true });
    },
    onError: () => toast.error(t("views.removeFailed")),
  });

  // A phone opens a view as its own page, with Back to the list and Remove in its bar.
  if (!wide && open) {
    return (
      <Page
        title={open.title}
        intro={open.use}
        back={{ to: "/company/views" }}
        actions={
          canRemove ? (
            <IconButton
              variant="raised"
              label={t("views.remove")}
              data-action="remove-view"
              disabled={remove.isPending}
              onClick={() => remove.mutate(open)}
            >
              <Trash2 aria-hidden />
            </IconButton>
          ) : null
        }
      >
        <ViewDetail view={open} />
      </Page>
    );
  }

  if (!wide && openReady) {
    return (
      <Page title={openReady.title} intro={openReady.use} back={{ to: "/company/views" }}>
        <ReadyViewDetail view={openReady} />
        <Button
          variant="primary"
          size="lg"
          data-action="add-view"
          busy={add.isPending}
          onClick={() => add.mutate(openReady)}
          icon={<Plus aria-hidden />}
        >
          {t("views.ready.add")}
        </Button>
      </Page>
    );
  }

  return (
    <Page
      title={t("views.title")}
      intro={t("views.intro")}
      back={{ to: "/company" }}
      width={wide ? "wide" : "column"}
    >
      {list.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={3} />
      ) : list.isError ? (
        <LoadError
          message={t("views.loadError")}
          retry={t("common.retry")}
          onRetry={() => void list.refetch()}
        />
      ) : wide && (open || openReady) ? (
        <div className="grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-4 min-[1200px]:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            {views.length > 0 ? <ViewList views={views} current={open?.name ?? null} /> : null}
            {ready.length > 0 ? (
              <ReadyViewList views={ready} current={openReady?.id ?? null} />
            ) : null}
            <RecentChanges
              id="views-changes"
              title={t("views.recentChanges")}
              link={t("company.changes.title")}
              subjects={SUBJECTS}
              footLink={false}
            />
          </div>
          {open ? (
            <Opened
              title={open.title}
              use={open.use}
              action={
                canRemove ? (
                  <Button
                    variant="quiet"
                    size="sm"
                    data-action="remove-view"
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(open)}
                    icon={<Trash2 aria-hidden />}
                  >
                    {t("views.remove")}
                  </Button>
                ) : null
              }
            >
              <ViewDetail view={open} />
            </Opened>
          ) : openReady ? (
            <Opened
              title={openReady.title}
              use={openReady.use}
              action={
                <Button
                  variant="primary"
                  data-action="add-view"
                  busy={add.isPending}
                  onClick={() => add.mutate(openReady)}
                  icon={<Plus aria-hidden />}
                >
                  {t("views.ready.add")}
                </Button>
              }
            >
              <ReadyViewDetail view={openReady} />
            </Opened>
          ) : null}
        </div>
      ) : (
        <>
          {views.length === 0 ? (
            <EmptyState id="views-empty">{t("views.empty")}</EmptyState>
          ) : (
            <ViewList views={views} current={null} />
          )}
          {ready.length > 0 ? <ReadyViewList views={ready} current={null} /> : null}
        </>
      )}
    </Page>
  );
}

/** The open view beside the lists: its title and use with its one action, then what it holds. */
function Opened({
  title,
  use,
  action,
  children,
}: {
  title: string;
  use: string;
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex items-start justify-between gap-3 px-1">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="truncate font-heading text-title">{title}</h2>
          <p className="text-subhead text-pretty text-ink-2">{use}</p>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
