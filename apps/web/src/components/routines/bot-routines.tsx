import { groupRoutines, routineKey } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";

import { useBotOf } from "@/components/connections/bot-subpage";
import { BackButton } from "@/components/back-button";
import { BotFace } from "@/components/bot-face";
import { Page } from "@/components/page";
import { useTwoPanes, useWide } from "@/components/shell/browser";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { orpc } from "@/utils/orpc";

import { listRefresh, useRoutineToggle } from "./actions";
import { NewRoutineSheet } from "./new-routine-sheet";
import { RoutinesHeld } from "./parts";
import { RoutineList } from "./routine-list";
import { RoutinePane } from "./routine-pane";
import { useRoutineWords } from "./use-words";

/**
 * One Bot's routines grouped by when they next run, each with its switch; where the window has
 * room, the open routine (`routineId`, else the first) beside the list. Also the new-routine sheet
 * and the notice when Hermes's scheduler is not running.
 */
export function BotRoutines({
  botId,
  routineId,
  adding,
}: {
  botId: string;
  routineId?: string;
  adding: boolean;
}) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const wide = useWide();
  const split = useTwoPanes();
  const { now } = useRoutineWords();
  const bot = useBotOf(botId);
  const list = useQuery({
    ...orpc.routines.list.queryOptions({ input: { botId } }),
    refetchInterval: (query) => listRefresh(query.state.data),
    meta: { ownErrorState: true },
  });
  const toggle = useRoutineToggle();
  const setAdding = (open: boolean) =>
    void navigate({
      to: "/bots/$botId/routines",
      params: { botId },
      search: open ? { new: true } : {},
      replace: true,
    });

  if (bot.missing) {
    return (
      <div className="flex min-h-pane flex-col items-center justify-center gap-4 px-5 text-center">
        <h1 className="sr-only">{t("routines.title")}</h1>
        <BotFace botId={botId} size={64} state="offline" />
        <p className="text-title">{t("routines.botGone")}</p>
        <BackButton fallback={{ to: "/" }} />
      </div>
    );
  }

  const routines = list.data?.routines ?? [];
  const offline = list.data?.offline.includes(botId);
  const any = list.isSuccess && !offline && routines.length > 0;
  const first = groupRoutines(routines, now, i18n.language)[0]?.routines[0];
  const open =
    routineId === undefined ? first : routines.find((r) => r.botId === botId && r.id === routineId);
  const add = t("routines.newRoutine");

  return (
    <Page
      title={t("routines.title")}
      back={{ to: "/bots/$botId/about", params: { botId } }}
      intro={t("routines.botIntro", { name: bot.name })}
      width={split && any ? "wide" : "column"}
      actions={
        any && !wide ? (
          <IconButton
            data-action="new-routine"
            variant="primary"
            label={add}
            onClick={() => setAdding(true)}
          >
            <Plus strokeWidth={2} aria-hidden />
          </IconButton>
        ) : null
      }
      aside={
        any && wide ? (
          <MainAction
            data-action="new-routine"
            icon={<Plus aria-hidden />}
            onClick={() => setAdding(true)}
          >
            {add}
          </MainAction>
        ) : null
      }
    >
      {list.isPending ? (
        <ListSkeleton rows={2} />
      ) : list.isError ? (
        <LoadError
          botId={botId}
          message={t("routines.loadError")}
          onRetry={() => void list.refetch()}
        />
      ) : (
        <div className="space-y-4">
          <RoutinesHeld list={list.data} />
          {offline ? null : routines.length === 0 ? (
            <section className="flex flex-col items-center gap-3 px-2 pt-10 pb-6 text-center">
              <BotFace botId={botId} hue={bot.hue} size={96} />
              <h2 className="mt-2 text-title">{t("routines.emptyTitle")}</h2>
              <p className="max-w-90 text-subhead text-ink-2">
                {t("routines.emptyBody", { name: bot.name })}
              </p>
              <Button
                variant="primary"
                size="lg"
                onClick={() => setAdding(true)}
                className="mt-3 w-auto min-w-64 px-6"
              >
                {add}
              </Button>
            </section>
          ) : split ? (
            <div className="grid grid-cols-[24rem_minmax(0,1fr)] items-start gap-4">
              <RoutineList
                routines={routines}
                botOf={() => bot}
                showBot={false}
                split
                current={open}
                link="page"
                toggle={toggle}
              />
              {open ? (
                <RoutinePane
                  key={routineKey(open.botId, open.id)}
                  routine={open}
                  named
                  onDeleted={() =>
                    void navigate({
                      to: "/bots/$botId/routines",
                      params: { botId },
                      replace: true,
                    })
                  }
                />
              ) : (
                <EmptyState role="status">{t("routines.detail.gone")}</EmptyState>
              )}
            </div>
          ) : (
            <RoutineList
              routines={routines}
              botOf={() => bot}
              showBot={false}
              split={false}
              link="page"
              toggle={toggle}
            />
          )}
        </div>
      )}
      {list.isSuccess && !offline ? (
        <NewRoutineSheet
          key={botId}
          botId={botId}
          botName={bot.name}
          open={adding}
          onOpenChange={setAdding}
        />
      ) : null}
    </Page>
  );
}
