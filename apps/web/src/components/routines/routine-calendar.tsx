import type { Bot } from "@novogent/api/schemas/bots";
import type { Routine } from "@novogent/api/schemas/routines";
import {
  addDays,
  calendarOf,
  dayKey,
  dayStart,
  routineKey,
  spanDays,
  stepSpan,
  weekOrder,
  type CalendarDay,
  type CalendarRepeat,
  type CalendarRun,
  type CalendarSpan,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Button, IconButton } from "@novogent/ui/components/button";
import { Segmented } from "@novogent/ui/components/segmented";
import { hueForBot } from "@novogent/tokens";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { BotFace } from "@/components/bot-face";
import { EmptyState } from "@/components/states";

import { useRoutineWords } from "./use-words";

type BotInfo = Pick<Bot, "id" | "name" | "isDefault" | "hue">;

const SPANS: readonly CalendarSpan[] = ["day", "week", "month"];
const DOTS = 3;

// A `YYYY-MM-DD` key as a date to format; read in UTC so no zone moves it to the next day.
const keyDate = (key: string) => {
  const [y = 1970, mo = 1, d = 1] = key.split("-").map(Number);
  return Date.UTC(y, mo - 1, d);
};

/**
 * Every Bot's routines on a calendar: a day, a week or a month on the reader's clock, with the
 * runs still ahead in each day, each in its Bot's colour and opening the routine.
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
  const { t, i18n } = useTranslation();
  const { now, name, schedule } = useRoutineWords();
  const locale = i18n.language;
  const today = dayKey(now);
  const days = spanDays(day, span, locale);
  const last = days.at(-1)?.key ?? day;
  const from = days[0]?.start ?? dayStart(day);
  const to = dayStart(addDays(last, 1));
  const { runs, repeats } = calendarOf(routines, from, to, now);
  const routineOf = new Map(
    routines.map((routine) => [routineKey(routine.botId, routine.id), routine]),
  );

  const byDay = new Map<string, CalendarRun[]>();
  for (const run of runs) {
    const key = dayKey(run.at);
    byDay.set(key, [...(byDay.get(key) ?? []), run]);
  }
  const repeatsOn = (target: CalendarDay) => {
    const end = dayStart(addDays(target.key, 1));
    return target.key < today ? [] : repeats.filter((repeat) => repeat.from < end);
  };

  const fmt = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" });
  const title =
    span === "day"
      ? fmt({ weekday: "long", day: "numeric", month: "long" }).format(keyDate(day))
      : span === "week"
        ? fmt({ day: "numeric", month: "short", year: "numeric" }).formatRange(
            keyDate(days[0]?.key ?? day),
            keyDate(last),
          )
        : fmt({ month: "long", year: "numeric" }).format(keyDate(day));
  const showsToday = days.some((d) => d.key === today && d.inMonth);
  const selected = days.find((d) => d.key === day) ?? days[0];

  const listOf = (target: CalendarDay) => (
    <DayRuns
      key={target.key}
      day={target}
      today={target.key === today}
      runs={byDay.get(target.key) ?? []}
      repeats={repeatsOn(target)}
      routineOf={routineOf}
      botOf={botOf}
      heading={span !== "day"}
      nameOf={name}
      scheduleOf={schedule}
    />
  );

  return (
    <div>
      <Segmented
        legend={t("routines.calendar.span")}
        value={span}
        options={SPANS.map((value) => ({
          value,
          label: t(`routines.calendar.${value}`),
          name: t(`routines.calendar.${value}`),
        }))}
        onChange={(value) => onMove({ span: value })}
      />
      <div className="mt-3 mb-4 flex items-center gap-1">
        <IconButton
          variant="accent"
          label={t(`routines.calendar.previous.${span}`)}
          onClick={() => onMove({ day: stepSpan(day, span, -1) })}
        >
          <ChevronLeft className="rtl:rotate-180" aria-hidden />
        </IconButton>
        <h2
          aria-live="polite"
          className="min-w-0 flex-1 truncate text-center text-body font-semibold"
        >
          {title}
        </h2>
        <IconButton
          variant="accent"
          label={t(`routines.calendar.next.${span}`)}
          onClick={() => onMove({ day: stepSpan(day, span, 1) })}
        >
          <ChevronRight className="rtl:rotate-180" aria-hidden />
        </IconButton>
      </div>
      {showsToday ? null : (
        <div className="-mt-2 mb-4 flex justify-center">
          <Button variant="accent" onClick={() => onMove({ day: today })}>
            {t("routines.calendar.today")}
          </Button>
        </div>
      )}

      {span === "month" ? (
        <>
          <MonthGrid
            days={days}
            today={today}
            selected={selected?.key ?? day}
            countOf={(target) => (byDay.get(target.key)?.length ?? 0) + repeatsOn(target).length}
            huesOf={(target) => [
              ...new Set(
                [...repeatsOn(target), ...(byDay.get(target.key) ?? [])].map((entry) =>
                  hueForBot(botOf(entry.botId)),
                ),
              ),
            ]}
            onPick={(key) => onMove({ day: key })}
          />
          <div className="mt-6">{selected ? listOf(selected) : null}</div>
        </>
      ) : runs.length === 0 && repeats.length === 0 ? (
        <EmptyState role="status">{t("routines.calendar.nothingSpan")}</EmptyState>
      ) : (
        <div className="space-y-6">{days.map(listOf)}</div>
      )}
      <p className="mt-6 px-4 text-footnote text-pretty text-ink-3">
        {t("routines.calendar.ahead")}
      </p>
    </div>
  );
}

function MonthGrid({
  days,
  today,
  selected,
  countOf,
  huesOf,
  onPick,
}: {
  days: CalendarDay[];
  today: string;
  selected: string;
  countOf: (day: CalendarDay) => number;
  huesOf: (day: CalendarDay) => number[];
  onPick: (key: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  const long = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const order = weekOrder(locale);
  return (
    <div>
      <div aria-hidden className="mb-1 grid grid-cols-7 text-center text-caption text-ink-3">
        {order.map((n) => (
          // 4 Jan 1970 was a Sunday, so weekday n is that date plus n.
          <span key={n}>{weekday.format(Date.UTC(1970, 0, 4 + n))}</span>
        ))}
      </div>
      <ul className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const count = countOf(day);
          const hues = huesOf(day);
          const label = t("routines.calendar.dayRuns", {
            day: long.format(keyDate(day.key)),
            runs:
              count === 0 ? t("routines.calendar.nothing") : t("routines.calendar.runs", { count }),
          });
          return (
            <li key={day.key}>
              <button
                type="button"
                data-day={day.key}
                aria-pressed={day.key === selected}
                aria-label={label}
                aria-current={day.key === today ? "date" : undefined}
                onClick={() => onPick(day.key)}
                className="pressable flex h-14 w-full flex-col items-center justify-start gap-1 rounded-lg pt-1.5 aria-pressed:bg-fill-2"
              >
                <span
                  className={`grid size-7 place-items-center rounded-full text-subhead tabular-nums ${
                    day.key === today
                      ? "bg-accent font-semibold text-accent-ink"
                      : day.inMonth
                        ? "text-ink"
                        : "text-ink-2"
                  }`}
                >
                  {Number(day.key.slice(8))}
                </span>
                <span aria-hidden className="flex h-1.5 items-center gap-0.5">
                  {hues.slice(0, DOTS).map((hue) => (
                    <span key={hue} className="size-1.5 rounded-full bg-accent" />
                  ))}
                  {hues.length > DOTS ? (
                    <span className="text-caption leading-none text-ink-3">+</span>
                  ) : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DayRuns({
  day,
  today,
  runs,
  repeats,
  routineOf,
  botOf,
  heading,
  nameOf,
  scheduleOf,
}: {
  day: CalendarDay;
  today: boolean;
  runs: CalendarRun[];
  repeats: CalendarRepeat[];
  routineOf: Map<string, Routine>;
  botOf: (id: string) => BotInfo;
  heading: boolean;
  nameOf: (routine: Routine) => string;
  scheduleOf: (routine: Routine) => string;
}) {
  const { t, i18n } = useTranslation();
  const time = new Intl.DateTimeFormat(i18n.language, { hour: "numeric", minute: "2-digit" });
  const date = new Intl.DateTimeFormat(i18n.language, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  const headingId = `calendar-day-${day.key}`;
  const empty = runs.length === 0 && repeats.length === 0;

  const row = (key: string, routine: Routine | undefined, when: string, detail: string) => {
    if (!routine) return null;
    const bot = botOf(routine.botId);
    const hue = hueForBot(bot);
    return (
      <li key={key} className="not-first:separator-t">
        <Link
          to="/bots/$botId/routines/$routineId"
          params={{ botId: routine.botId, routineId: routine.id }}
          className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-fill-2"
        >
          <span className="w-16 shrink-0 text-subhead font-medium text-ink tabular-nums">
            {when}
          </span>
          <BotFace botId={bot.id} hue={hue} size={24} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-body font-medium">{nameOf(routine)}</span>
            <span className="block truncate text-footnote text-ink-2">{detail}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-ink-3 rtl:rotate-180" aria-hidden />
        </Link>
      </li>
    );
  };

  return (
    <section aria-labelledby={heading ? headingId : undefined} data-calendar-day={day.key}>
      {heading ? (
        <h3 id={headingId} className="mb-2 flex items-baseline gap-2 px-4">
          <span className="text-subhead font-semibold">{date.format(keyDate(day.key))}</span>
          {today ? (
            <span className="text-footnote font-medium text-accent">
              {t("routines.calendar.today")}
            </span>
          ) : null}
        </h3>
      ) : null}
      {empty ? (
        <p className="px-4 text-footnote text-ink-3">{t("routines.calendar.nothing")}</p>
      ) : (
        <ul className="card overflow-hidden">
          {repeats.map((repeat) => {
            const key = routineKey(repeat.botId, repeat.routineId);
            const routine = routineOf.get(key);
            return row(
              `repeat-${key}`,
              routine,
              t("routines.calendar.allDay"),
              routine ? `${botOf(routine.botId).name} · ${scheduleOf(routine)}` : "",
            );
          })}
          {runs.map((run) => {
            const key = routineKey(run.botId, run.routineId);
            const routine = routineOf.get(key);
            return row(
              `${key}-${run.at}`,
              routine,
              time.format(run.at),
              routine ? botOf(routine.botId).name : "",
            );
          })}
        </ul>
      )}
    </section>
  );
}
