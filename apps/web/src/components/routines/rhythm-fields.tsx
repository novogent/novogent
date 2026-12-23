import { cronFields, monthLength } from "@novogent/api/schemas/cron-line";
import { monthName, twelveHourClock, type RoutineDraft } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Input } from "@novogent/ui/components/field";
import { Segmented } from "@novogent/ui/components/segmented";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { useId, useMemo, type ReactNode } from "react";

import { Field } from "./controls";

// The parts of a routine's schedule that belong to one rhythm: an interval, several hours of a day,
// a day of the month or of the year, and a line of the person's own.

const pad = (n: number) => String(n).padStart(2, "0");
const MINUTES = Array.from({ length: 60 }, (_, minute) => ({
  value: String(minute),
  label: pad(minute),
}));
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const numbers = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));

function Note({ id, bad, children }: { id?: string; bad?: boolean; children: ReactNode }) {
  return (
    <p
      id={id}
      aria-live="polite"
      className={cn("px-4 text-footnote text-pretty", bad ? "text-danger" : "text-ink-2")}
    >
      {children}
    </p>
  );
}

/** How long between runs: a number and its unit, up to a week. */
export function EveryField({
  value,
  onChange,
}: {
  value: RoutineDraft["every"];
  onChange: (value: RoutineDraft["every"]) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const note = useId();
  const most = value.unit === "hours" ? 7 * 24 : 7 * 24 * 60;
  const bad = value.count < 1 || value.count > most;
  return (
    <Field label={t("routines.form.howOften")} labelFor={id}>
      <div className="flex items-center gap-2">
        <Input
          id={id}
          data-field="every"
          inputMode="numeric"
          autoComplete="off"
          maxLength={5}
          value={value.count === 0 ? "" : String(value.count)}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? note : undefined}
          onChange={(event) =>
            onChange({ ...value, count: Number(event.target.value.replace(/\D/g, "")) })
          }
          className="h-11 w-24 tabular-nums"
        />
        <Segmented
          legend={t("routines.form.unit")}
          value={value.unit}
          onChange={(unit) => onChange({ ...value, unit })}
          options={[
            {
              value: "minutes",
              label: t("routines.form.minutes", { count: value.count }),
              name: t("routines.form.minutes", { count: value.count }),
            },
            {
              value: "hours",
              label: t("routines.form.hours", { count: value.count }),
              name: t("routines.form.hours", { count: value.count }),
            },
          ]}
          className="flex-1"
        />
      </div>
      {bad ? (
        <Note id={note} bad>
          {t("routines.form.problem.every", { count: most })}
        </Note>
      ) : null}
    </Field>
  );
}

/** The hours of a day a routine runs at, each on its own, and the minute they share. */
export function HoursField({
  draft,
  onChange,
}: {
  draft: Pick<RoutineDraft, "hours" | "minute">;
  onChange: (change: Partial<RoutineDraft>) => void;
}) {
  const { t, i18n } = useTranslation();
  const hoursId = useId();
  const minuteId = useId();
  const locale = i18n.language;
  const names = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { hour: "numeric", timeZone: "UTC" });
    return HOURS.map((hour) =>
      twelveHourClock(locale) ? format.format(Date.UTC(2000, 0, 3, hour)) : pad(hour),
    );
  }, [locale]);
  const { hours, minute } = draft;
  return (
    <>
      <Field
        label={t("routines.form.whichHours")}
        labelId={hoursId}
        hint={
          hours.length === 0 ? (
            <span className="text-footnote text-danger">{t("routines.form.problem.hours")}</span>
          ) : null
        }
      >
        <div role="group" aria-labelledby={hoursId} className="grid grid-cols-6 gap-1.5">
          {HOURS.map((hour) => {
            const on = hours.includes(hour);
            return (
              <button
                key={hour}
                type="button"
                data-hour={hour}
                aria-pressed={on}
                onClick={() =>
                  onChange({
                    hours: on
                      ? hours.filter((each) => each !== hour)
                      : [...hours, hour].sort((a, b) => a - b),
                  })
                }
                className={cn(
                  "pressable h-11 rounded-full text-footnote font-semibold tabular-nums transition-colors duration-200",
                  on ? "bg-accent text-accent-ink" : "bg-fill-2 text-ink-2 hover:bg-fill-3",
                )}
              >
                {names[hour]}
              </button>
            );
          })}
        </div>
      </Field>
      <Field label={t("routines.form.minute")} labelId={minuteId}>
        <Select
          name="shared-minute"
          aria-labelledby={minuteId}
          value={String(minute)}
          options={MINUTES}
          onValueChange={(next) => onChange({ minute: Number(next) })}
          className="h-12 tabular-nums"
        />
      </Field>
    </>
  );
}

/** The day of the month a routine runs on, with what a month without that day does. */
export function MonthDayField({
  value,
  onChange,
}: {
  value: RoutineDraft["monthDay"];
  onChange: (value: RoutineDraft["monthDay"]) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <Field label={t("routines.form.monthDay")} labelId={id}>
      <Select
        name="month-day"
        aria-labelledby={id}
        value={String(value)}
        options={[{ value: "last", label: t("routines.form.lastDay") }, ...numbers(31)]}
        onValueChange={(next) => onChange(next === "last" ? "last" : Number(next))}
        className="h-12 tabular-nums"
      />
      {value !== "last" && value > 28 ? (
        <Note>{t("routines.form.shortMonths", { count: value })}</Note>
      ) : null}
    </Field>
  );
}

/** The day of the year a routine runs on; the days offered are the ones the month has. */
export function YearDayField({
  draft,
  onChange,
}: {
  draft: Pick<RoutineDraft, "month" | "monthDay">;
  onChange: (change: Partial<RoutineDraft>) => void;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const longest = monthLength(draft.month);
  const day = draft.monthDay === "last" ? longest : Math.min(draft.monthDay, longest);
  const months = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        value: String(i + 1),
        label: monthName(i + 1, i18n.language),
      })),
    [i18n.language],
  );
  return (
    <Field label={t("routines.form.date")} labelId={id}>
      <div role="group" aria-labelledby={id} className="grid grid-cols-[2fr_1fr] gap-2">
        <Select
          name="year-month"
          aria-label={t("routines.form.month")}
          value={String(draft.month)}
          options={months}
          onValueChange={(next) => onChange({ month: Number(next) })}
          className="h-12"
        />
        <Select
          name="year-day"
          aria-label={t("routines.form.day")}
          value={String(day)}
          options={numbers(longest)}
          onValueChange={(next) => onChange({ monthDay: Number(next) })}
          className="h-12 tabular-nums"
        />
      </div>
      {draft.month === 2 && day === 29 ? <Note>{t("routines.form.leapYears")}</Note> : null}
    </Field>
  );
}

/** A cron line of the person's own, checked as it is typed. */
export function LineField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const note = useId();
  const bad = value.trim() !== "" && !cronFields(value);
  return (
    <Field label={t("routines.form.line")} labelFor={id}>
      <Input
        id={id}
        data-field="line"
        value={value}
        maxLength={120}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={bad || undefined}
        aria-describedby={note}
        placeholder="0 9 1 * *"
        className="h-12 font-mono"
        onChange={(event) => onChange(event.target.value)}
      />
      <Note id={note} bad={bad}>
        {bad ? t("routines.form.problem.line") : t("routines.form.lineNote")}
      </Note>
    </Field>
  );
}
