import { routineKey } from "@novogent/core";
import { useBotRoutines, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";

import { back, backTo, type Path } from "@/lib/go";

import { RoutinesHeld } from "./parts";
import { RoutinePane } from "./routine-pane";

/** One routine on a page of its own, where the list has no room beside it. */
export function RoutineDetail({ botId, routineId }: { botId: string; routineId: string }) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const list = useBotRoutines(botId);
  const routine = list.data?.routines.find((r) => r.botId === botId && r.id === routineId);
  const home: Path = `/bots/${botId}/routines`;

  if (list.isPending || list.isError || !routine || list.data.offline.includes(botId))
    return (
      <Page title={t("routines.title")} onBack={() => back(home)}>
        {list.isPending ? (
          <ListSkeleton rows={3} />
        ) : list.isError ? (
          <LoadError message={t("routines.loadError")} onRetry={() => void list.refetch()} />
        ) : list.data.offline.includes(botId) ? (
          <RoutinesHeld list={list.data} />
        ) : (
          <EmptyState
            title={t("routines.detail.gone")}
            action={<Button onPress={() => backTo(home)}>{t("routines.title")}</Button>}
          />
        )}
      </Page>
    );
  return (
    <Page title={words.name(routine)} onBack={() => back(home)}>
      <RoutinesHeld list={list.data} />
      <RoutinePane
        key={routineKey(botId, routineId)}
        routine={routine}
        named={false}
        onDeleted={() => back(home)}
      />
    </Page>
  );
}
