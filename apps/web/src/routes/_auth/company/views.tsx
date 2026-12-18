import type { ViewSummary } from "@novogent/api/schemas/views";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

import { RecentChanges } from "@/components/company/changes";
import { ViewDetail, ViewList } from "@/components/company/views";
import { Page } from "@/components/page";
import { useWide } from "@/components/shell/browser";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { client, orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/views")({
  validateSearch: (search: Record<string, unknown>): { view?: string } => ({
    view: typeof search.view === "string" && search.view !== "" ? search.view : undefined,
  }),
  component: ViewsScreen,
});

const SUBJECTS = ["view"] as const;

/**
 * The views Bots registered to draw a reply's data (ADR-025). The wide frame shows the list beside
 * the open view (the first until another is chosen) and the views' recent changes under the list;
 * a phone shows the list, and a view as a page of its own. Removing one needs no confirmation: it
 * leaves the replies already drawn with it as they are, and the change log undoes it.
 */
function ViewsScreen() {
  const { t } = useTranslation();
  const wide = useWide();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const list = useQuery({ ...orpc.views.list.queryOptions(), meta: { ownErrorState: true } });
  const views = list.data ?? [];
  const named = views.find((view) => view.name === search.view);
  const open = wide ? (named ?? views[0]) : named;
  const remove = useMutation({
    mutationFn: (view: ViewSummary) => client.views.remove({ name: view.name }),
    onSuccess: (next, view) => {
      queryClient.setQueryData(orpc.views.list.queryKey(), next);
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
          <IconButton
            variant="raised"
            label={t("views.remove")}
            data-action="remove-view"
            disabled={remove.isPending}
            onClick={() => remove.mutate(open)}
          >
            <Trash2 aria-hidden />
          </IconButton>
        }
      >
        <ViewDetail view={open} />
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
      ) : views.length === 0 ? (
        <EmptyState id="views-empty">{t("views.empty")}</EmptyState>
      ) : wide && open ? (
        <div className="grid grid-cols-[16rem_minmax(0,1fr)] items-start gap-4 min-[1200px]:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <ViewList views={views} current={open.name} />
            <RecentChanges
              id="views-changes"
              title={t("views.recentChanges")}
              link={t("company.changes.title")}
              subjects={SUBJECTS}
              footLink={false}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-start justify-between gap-3 px-1">
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 className="truncate font-heading text-title">{open.title}</h2>
                <p className="text-subhead text-pretty text-ink-2">{open.use}</p>
              </div>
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
            </div>
            <ViewDetail view={open} />
          </div>
        </div>
      ) : (
        <ViewList views={views} current={null} />
      )}
    </Page>
  );
}
