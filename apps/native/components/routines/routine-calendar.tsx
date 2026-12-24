import type { Bot } from "@novogent/api/schemas/bots";
import type { Routine } from "@novogent/api/schemas/routines";
import {
  type CalendarDay,
  type CalendarSpan,
  dateFormat,
  routineKey,
  stepSpan,
  weekdayName,
  weekOrder,
} from "@novogent/core";
import { keyDate, useCalendarView } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { hueForBot } from "@novogent/tokens";
import { Button, IconButton } from "@novogent/ui-native/components/button";
import { Card, ListGroup, Row } from "@novogent/ui-native/components/list";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { EmptyState } from "@novogent/ui-native/components/states";
import { Text } from "@novogent/ui-native/components/text";
import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { I18nManager, View } from "react-native";

import { BotFace } from "@/components/bot-face";
import { go } from "@/lib/go";

type BotInfo = Pick<Bot, "id" | "name" | "isDefault" | "hue">;
type CalendarView = ReturnType<typeof useCalendarView>;

const SPANS: readonly CalendarSpan[] = ["day", "week", "month"];
const DOTS = 3;

/**
 * Every Bot's routines on a calendar: a day, a week or a month on the reader's clock, with the runs
 * still ahead in each day, each with its Bot and opening the routine.
 */
export function RoutineCalendar({
  routines,
  botOf,
  span,
  day,
  onMove,
}: {
  routines: readonly Routine[];
  botOf: (id: string) => BotInfo;
  span: CalendarSpan;
  /** The day the view is around, and the one the month view lists below its grid. */
  day: string;
  onMove: (to: { span?: CalendarSpan; day?: string }) => void;
}) {
  const { t } = useTranslation();
  const view = useCalendarView(routines, span, day);
  const { today, selected } = view;
  const [earlier, later] = I18nManager.isRTL
    ? [ChevronRight, ChevronLeft]
    : [ChevronLeft, ChevronRight];
  const listOf = (target: CalendarDay) => (
    <DayRuns key={target.key} day={target} view={view} botOf={botOf} heading={span !== "day"} />
  );

  return (
    <View className="gap-4">
      <Segmented
        legend={t("routines.calendar.span")}
        value={span}
        surface="ground"
        options={SPANS.map((value) => ({ value, label: t(`routines.calendar.${value}`) }))}
        onChange={(value) => onMove({ span: value })}
      />
      <View className="flex-row items-center gap-1">
        <IconButton
          testID="calendar-previous"
          icon={earlier}
          label={t(`routines.calendar.previous.${span}`)}
          onPress={() => onMove({ day: stepSpan(day, span, -1) })}
        />
        <Text
          strong
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          className="flex-1 text-center"
        >
          {view.title}
        </Text>
        <IconButton
          testID="calendar-next"
          icon={later}
          label={t(`routines.calendar.next.${span}`)}
          onPress={() => onMove({ day: stepSpan(day, span, 1) })}
        />
      </View>
      {view.showsToday ? null : (
        <View className="items-center">
          <Button testID="calendar-today" size="sm" onPress={() => onMove({ day: today })}>
            {t("routines.calendar.today")}
          </Button>
        </View>
      )}

      {span === "month" ? (
        <>
          <MonthGrid
            view={view}
            selected={selected?.key ?? day}
            botOf={botOf}
            onPick={(key) => onMove({ day: key })}
          />
          {selected ? listOf(selected) : null}
        </>
      ) : view.empty ? (
        <EmptyState
          title={t(view.over ? "routines.calendar.over" : "routines.calendar.nothingSpan")}
        />
      ) : (
        view.listed.map(listOf)
      )}
      <Text size="footnote" tone="ink-3" className="px-1">
        {t("routines.calendar.ahead")}
      </Text>
    </View>
  );
}

function MonthGrid({
  view,
  selected,
  botOf,
  onPick,
}: {
  view: CalendarView;
  selected: string;
  botOf: (id: string) => BotInfo;
  onPick: (key: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const long = dateFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const weeks = Array.from({ length: Math.ceil(view.days.length / 7) }, (_, week) =>
    view.days.slice(week * 7, week * 7 + 7),
  );
  return (
    <Card className="px-1.5 py-3">
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        className="flex-row pb-1"
      >
        {weekOrder(locale).map((weekday) => (
          <Text key={weekday} size="caption" tone="ink-3" className="flex-1 text-center">
            {weekdayName(weekday, locale, "narrow")}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]?.key} className="flex-row">
          {week.map((day) => {
            const entries = [...view.repeatsOn(day), ...view.runsOn(day)];
            const hues = [...new Set(entries.map((entry) => hueForBot(botOf(entry.botId))))];
            const now = day.key === view.today;
            return (
              <View key={day.key} className="flex-1 p-0.5">
                <Pressable
                  testID={`calendar-${day.key}`}
                  accessibilityLabel={[
                    t("routines.calendar.dayRuns", {
                      day: long.format(keyDate(day.key)),
                      runs:
                        entries.length === 0
                          ? t(
                              view.isOver(day)
                                ? "routines.calendar.overDay"
                                : "routines.calendar.nothing",
                            )
                          : t("routines.calendar.runCount", { count: entries.length }),
                    }),
                    now ? t("routines.calendar.today") : null,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  accessibilityState={{ selected: day.key === selected }}
                  onPress={() => onPick(day.key)}
                  className={`min-h-13 items-center gap-1 rounded-lg pt-1.5 ${
                    day.key === selected ? "bg-fill-2" : ""
                  }`}
                >
                  <View
                    className={`min-h-7 min-w-7 items-center justify-center rounded-full ${now ? "bg-accent" : ""}`}
                  >
                    <Text
                      size="subhead"
                      strong={now}
                      tone={now ? "accent-ink" : day.inMonth ? "ink" : "ink-3"}
                      className="tabular-nums"
                    >
                      {Number(day.key.slice(8))}
                    </Text>
                  </View>
                  <View className="h-1.5 flex-row items-center gap-0.5">
                    {hues.slice(0, DOTS).map((hue) => (
                      <View key={hue} className="size-1.5 rounded-full bg-accent" />
                    ))}
                    {hues.length > DOTS ? <View className="h-0.5 w-1.5 bg-ink-3" /> : null}
                  </View>
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </Card>
  );
}

function DayRuns({
  day,
  view,
  botOf,
  heading,
}: {
  day: CalendarDay;
  view: CalendarView;
  botOf: (id: string) => BotInfo;
  heading: boolean;
}) {
  const { t, i18n } = useTranslation();
  const time = dateFormat(i18n.language, { hour: "numeric", minute: "2-digit" });
  const date = dateFormat(i18n.language, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const runs = view.runsOn(day);
  const repeats = view.repeatsOn(day);
  const title = [
    date.format(keyDate(day.key)),
    ...(day.key === view.today ? [t("routines.calendar.today")] : []),
  ].join(" · ");

  const row = (key: string, routine: Routine | undefined, when: string, schedule: boolean) => {
    if (!routine) return null;
    const bot = botOf(routine.botId);
    return (
      <Row
        key={key}
        title={view.name(routine)}
        subtitle={schedule ? `${bot.name} · ${view.schedule(routine)}` : bot.name}
        detail={when}
        leading={<BotFace botId={bot.id} hue={hueForBot(bot)} size={32} />}
        opens
        onPress={() => go(`/bots/${routine.botId}/routines/${routine.id}`)}
      />
    );
  };

  if (runs.length === 0 && repeats.length === 0)
    return (
      <View testID={`day-${day.key}`} className="gap-1 px-1">
        {heading ? (
          <Text size="footnote" tone="ink-2" strong accessibilityRole="header">
            {title}
          </Text>
        ) : null}
        <Text size="footnote" tone="ink-3">
          {t(view.isOver(day) ? "routines.calendar.over" : "routines.calendar.nothing")}
        </Text>
      </View>
    );
  return (
    <View testID={`day-${day.key}`}>
      <ListGroup title={heading ? title : undefined}>
        {repeats.map((repeat) =>
          row(
            `repeat-${routineKey(repeat.botId, repeat.routineId)}`,
            view.routineOf(repeat),
            t("routines.calendar.allDay"),
            true,
          ),
        )}
        {runs.map((run) =>
          row(
            `${routineKey(run.botId, run.routineId)}-${run.at}`,
            view.routineOf(run),
            time.format(run.at),
            false,
          ),
        )}
      </ListGroup>
    </View>
  );
}
