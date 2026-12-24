import { groupRoutines, routineKey } from "@novogent/core";
import { useBotRoutines, useRoutineToggle, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton, MainAction } from "@novogent/ui-native/components/button";
import { Page } from "@novogent/ui-native/components/page";
import { EmptyState, ListSkeleton, LoadError } from "@novogent/ui-native/components/states";
import { Plus } from "lucide-react-native";
import { View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { useBotOf } from "@/components/connections/bot-subpage";
import { useShell } from "@/components/shell/shell-context";
import { useRoomy } from "@/lib/device";
import { back, go, swap } from "@/lib/go";

import { NewRoutineSheet } from "./new-routine-sheet";
import { RoutinesHeld } from "./parts";
import { RoutineList } from "./routine-list";
import { RoutinePane } from "./routine-pane";

/**
 * One Bot's routines grouped by when they next run, each with its switch; where the screen has
 * room, the open routine (`routineId`, else the first) beside the list. Also the new-routine sheet
 * and the notice when Hermes's scheduler is not running.
 */
export function BotRoutines({
  botId,
  routineId,
  adding,
  onAdding,
}: {
  botId: string;
  routineId?: string;
  adding: boolean;
  onAdding: (adding: boolean) => void;
}) {
  const { t, i18n } = useTranslation();
  const { wide } = useShell();
  const split = useRoomy();
  const { now } = useRoutineWords();
  const bot = useBotOf(botId);
  const list = useBotRoutines(botId);
  const toggle = useRoutineToggle();

  if (bot.missing)
    return (
      <Page title={t("routines.title")} onBack={() => back("/")}>
        <EmptyState
          art={<BotFace botId={botId} size={64} state="offline" />}
          title={t("routines.botGone")}
          action={<Button onPress={() => back("/")}>{t("common.back")}</Button>}
        />
      </Page>
    );

  const routines = list.data?.routines ?? [];
  const offline = list.data?.offline.includes(botId);
  const any = list.isSuccess && !offline && routines.length > 0;
  const open =
    routineId === undefined
      ? groupRoutines(routines, now, i18n.language)[0]?.routines[0]
      : routines.find((r) => r.botId === botId && r.id === routineId);
  const add = t("routines.newRoutine");
  const items = (
    <RoutineList
      routines={routines}
      botOf={() => bot}
      showBot={false}
      split={split}
      current={split ? open : null}
      onOpen={(routine) => (split ? swap : go)(`/bots/${botId}/routines/${routine.id}`)}
      toggle={toggle}
    />
  );

  return (
    <Page
      title={t("routines.title")}
      intro={t("routines.botIntro", { name: bot.name })}
      onBack={() => back(`/bots/${botId}/about`)}
      full={split && any}
      actions={
        any && !wide ? (
          <IconButton
            testID="new-routine"
            icon={Plus}
            variant="primary"
            label={add}
            onPress={() => onAdding(true)}
          />
        ) : undefined
      }
      action={
        any && wide ? (
          <MainAction testID="new-routine" icon={Plus} onPress={() => onAdding(true)}>
            {add}
          </MainAction>
        ) : undefined
      }
    >
      {list.isPending ? (
        <ListSkeleton rows={2} />
      ) : list.isError ? (
        <LoadError message={t("routines.loadError")} onRetry={() => void list.refetch()} />
      ) : (
        <>
          <RoutinesHeld list={list.data} />
          {offline ? null : routines.length === 0 ? (
            <EmptyState
              art={<BotFace botId={botId} hue={bot.hue} size={96} />}
              title={t("routines.emptyTitle")}
              body={t("routines.emptyBody", { name: bot.name })}
              action={
                <Button testID="new-routine" variant="primary" onPress={() => onAdding(true)}>
                  {add}
                </Button>
              }
            />
          ) : split ? (
            <View className="flex-row items-start gap-4">
              <View className="w-96">{items}</View>
              <View className="flex-1">
                {open ? (
                  <RoutinePane
                    key={routineKey(open.botId, open.id)}
                    routine={open}
                    named
                    onDeleted={() => swap(`/bots/${botId}/routines`)}
                  />
                ) : (
                  <EmptyState title={t("routines.detail.gone")} />
                )}
              </View>
            </View>
          ) : (
            items
          )}
        </>
      )}
      {list.isSuccess && !offline ? (
        <NewRoutineSheet
          key={botId}
          botId={botId}
          botName={bot.name}
          open={adding}
          onOpenChange={onAdding}
        />
      ) : null}
    </Page>
  );
}
