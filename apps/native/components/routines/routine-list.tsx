import type { Routine } from "@novogent/api/schemas/routines";
import { groupDays, groupRoutines, routineKey } from "@novogent/core";
import { lastRunText, useRoutineToggle, useRoutineWords } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Card } from "@novogent/ui-native/components/list";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { Pressable, View } from "react-native";

import { BotFace } from "@/components/bot-face";

export interface RowBot {
  name: string;
  hue: number;
}

/**
 * The routines grouped by when they next run, each group a white card of rows: the Bot's face, the
 * routine's name, when it runs and how it stands, and its switch. `split`, beside the open routine,
 * a row is one line shorter and marks the open one.
 */
export function RoutineList({
  routines,
  botOf,
  showBot,
  split,
  current,
  onOpen,
  toggle,
}: {
  routines: readonly Routine[];
  botOf: (id: string) => RowBot;
  /** Every Bot's routines: each row names its Bot. */
  showBot: boolean;
  split: boolean;
  /** The routine open beside the list. */
  current?: Routine | null;
  onOpen: (routine: Routine) => void;
  toggle: ReturnType<typeof useRoutineToggle>;
}) {
  const { t, i18n } = useTranslation();
  const { now } = useRoutineWords();
  return (
    <View className="gap-5">
      {groupRoutines(routines, now, i18n.language).map((group) => {
        const days = groupDays(group, i18n.language);
        return (
          <View key={group.key} testID={`routines-group-${group.key}`} className="gap-2">
            <View className="flex-row flex-wrap items-baseline justify-between gap-x-2 px-1">
              <Text size="title" accessibilityRole="header" className="shrink">
                {t(`routines.groups.${group.key}`)}
              </Text>
              {days ? (
                <Text size="footnote" tone="ink-3" className="tabular-nums">
                  {days}
                </Text>
              ) : null}
            </View>
            <Card>
              {group.routines.map((routine, index) => (
                <View key={routineKey(routine.botId, routine.id)}>
                  {index > 0 ? <View className="ms-18 me-4 h-px bg-line" /> : null}
                  <RoutineRow
                    routine={routine}
                    bot={botOf(routine.botId)}
                    showBot={showBot}
                    split={split}
                    current={
                      current != null &&
                      current.id === routine.id &&
                      current.botId === routine.botId
                    }
                    onOpen={() => onOpen(routine)}
                    toggle={toggle}
                  />
                </View>
              ))}
            </Card>
          </View>
        );
      })}
    </View>
  );
}

function RoutineRow({
  routine,
  bot,
  showBot,
  split,
  current,
  onOpen,
  toggle,
}: {
  routine: Routine;
  bot: RowBot;
  showBot: boolean;
  split: boolean;
  current: boolean;
  onOpen: () => void;
  toggle: ReturnType<typeof useRoutineToggle>;
}) {
  const { t } = useTranslation();
  const words = useRoutineWords();
  const name = words.name(routine);
  const schedule = words.schedule(routine);
  const on = routine.status === "on";
  const failing = on && !routine.running ? routine.failing : null;

  // What the row says under the name: running, paused, failing, or when it runs or how it went.
  const state = routine.running
    ? t("routines.card.running")
    : routine.status === "paused"
      ? t("routines.card.paused")
      : routine.status === "done"
        ? t("routines.card.done")
        : failing
          ? failing.kind === "delivery"
            ? t("routines.failing.delivery")
            : t("routines.failing.run", { count: failing.times })
          : split
            ? schedule
            : routine.nextRunAt !== null
              ? t("routines.card.next", { when: words.next(routine) })
              : lastRunText(routine, t, words.moment);
  const line = showBot ? `${bot.name} · ${state}` : state;

  return (
    <View
      testID={`routine-${routine.id}`}
      className={`flex-row items-center gap-2 pe-3 ${current ? "bg-fill-1" : ""}`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[name, split ? null : schedule, line].filter(Boolean).join(", ")}
        accessibilityState={{ selected: current }}
        onPress={onOpen}
        className="min-h-16 flex-1 flex-row items-center gap-3 py-2.5 ps-4 active:bg-fill-2"
      >
        <View className={on ? "" : "opacity-45"}>
          <BotFace botId={routine.botId} hue={bot.hue} size={44} />
        </View>
        <View className="flex-1">
          <Text size="subhead" strong numberOfLines={2}>
            {name}
          </Text>
          {split ? null : (
            <Text size="footnote" tone="ink-2" numberOfLines={2}>
              {schedule}
            </Text>
          )}
          <View className="flex-row items-center gap-1.5">
            {failing ? <View className="size-1.75 rounded-full bg-warning" /> : null}
            <Text
              size="caption"
              tone={failing ? "ink" : split ? "ink-2" : "ink-3"}
              numberOfLines={2}
              className="shrink tabular-nums"
            >
              {line}
            </Text>
          </View>
        </View>
      </Pressable>
      {routine.status === "done" ? null : (
        <Switch
          testID={`routine-switch-${routine.id}`}
          checked={on}
          label={t("routines.card.toggle", { name })}
          busy={toggle.pending(routine)}
          onCheckedChange={(next) => toggle.toggle(routine, next)}
        />
      )}
    </View>
  );
}
