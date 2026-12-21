import { routineKey } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { buttonVariants } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";

import { Page } from "@/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { listRefresh } from "./actions";
import { RoutinesHeld } from "./parts";
import { RoutinePane } from "./routine-pane";
import { useRoutineWords } from "./use-words";

/**
 * One routine on a page of its own, where the list has no room beside it (a phone, a narrow
 * window): its name as the page's title over the routine's card.
 */
export function RoutineDetail({ botId, routineId }: { botId: string; routineId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const words = useRoutineWords();
  const list = useQuery({
    ...orpc.routines.list.queryOptions({ input: { botId } }),
    refetchInterval: (query) => listRefresh(query.state.data),
    meta: { ownErrorState: true },
  });
  const routine = list.data?.routines.find((r) => r.botId === botId && r.id === routineId);
  const back = { to: "/bots/$botId/routines", params: { botId } } as const;

  if (list.isPending || list.isError || !routine || list.data.offline.includes(botId)) {
    return (
      <Page title={t("routines.title")} back={back}>
        {list.isPending ? (
          <ListSkeleton rows={3} />
        ) : list.isError ? (
          <LoadError
            botId={botId}
            message={t("routines.loadError")}
            onRetry={() => void list.refetch()}
          />
        ) : list.data.offline.includes(botId) ? (
          <RoutinesHeld list={list.data} />
        ) : (
          <EmptyState
            role="status"
            action={
              <Link {...back} className={buttonVariants({ variant: "accent" })}>
                {t("routines.title")}
              </Link>
            }
          >
            {t("routines.detail.gone")}
          </EmptyState>
        )}
      </Page>
    );
  }
  return (
    <Page title={words.name(routine)} back={back}>
      <div className="space-y-4">
        <RoutinesHeld list={list.data} />
        <RoutinePane
          key={routineKey(botId, routineId)}
          routine={routine}
          named={false}
          onDeleted={() => void navigate({ ...back, replace: true })}
        />
      </div>
    </Page>
  );
}
