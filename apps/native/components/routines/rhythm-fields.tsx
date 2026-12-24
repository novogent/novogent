import { cronFields, monthLength } from "@novogent/api/schemas/cron-line";
import { dateFormat, monthName, type RoutineDraft, twelveHourClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Field as TextField } from "@novogent/ui-native/components/field";
import { Segmented } from "@novogent/ui-native/components/segmented";
import { Select } from "@novogent/ui-native/components/select";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { Cell, Field } from "./controls";

// The parts of a routine's schedule that belong to one rhythm: an interval, several hours of a day,
// a day of the month or of the year, and a line of the person's own.

const pad = (n: number) => String(n).padStart(2, "0");
const MINUTES = Array.from({ length: 60 }, (_, minute) => ({
  value: String(minute),
  label: pad(minute),
}));
const HOURS_ACROSS = 6;
const HOUR_ROWS = Array.from({ length: 24 / HOURS_ACROSS }, (_, row) =>
  Array.from({ length: HOURS_ACROSS }, (__, at) => row * HOURS_ACROSS + at),
);
const numbers = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }));

function Note({ children }: { children: string }) {
  return (
    <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite">
      {children}
    </Text>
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
  const most = value.unit === "hours" ? 7 * 24 : 7 * 24 * 60;
  const bad = value.count < 1 || value.count > most;
  return (
    <View className="gap-2">
      <TextField
        testID="every"
        label={t("routines.form.howOften")}
        keyboardType="number-pad"
        maxLength={5}
        value={value.count === 0 ? "" : String(value.count)}
        onChangeText={(text) => onChange({ ...value, count: Number(text.replace(/\D/g, "")) })}
        error={bad ? t("routines.form.problem.every", { count: most }) : undefined}
      />
      <Segmented
        legend={t("routines.form.unit")}
        value={value.unit}
        onChange={(unit) => onChange({ ...value, unit })}
        options={[
          { value: "minutes", label: t("routines.form.minutes", { count: value.count }) },
          { value: "hours", label: t("routines.form.hours", { count: value.count }) },
        ]}
      />
    </View>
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
  const locale = i18n.language;
  const format = dateFormat(locale, { hour: "numeric", timeZone: "UTC" });
  const nameOf = (hour: number) =>
    twelveHourClock(locale) ? format.format(Date.UTC(2000, 0, 3, hour)) : pad(hour);
  const { hours, minute } = draft;
  return (
    <>
      <Field
        label={t("routines.form.whichHours")}
        hint={hours.length === 0 ? t("routines.form.problem.hours") : null}
      >
        <View accessibilityLabel={t("routines.form.whichHours")} className="gap-1.5">
          {HOUR_ROWS.map((row) => (
            <View key={row[0]} className="flex-row gap-1.5">
              {row.map((hour) => {
                const on = hours.includes(hour);
                return (
                  <Cell
                    key={hour}
                    testID={`hour-${hour}`}
                    label={nameOf(hour)}
                    name={nameOf(hour)}
                    on={on}
                    onPress={() =>
                      onChange({
                        hours: on
                          ? hours.filter((each) => each !== hour)
                          : [...hours, hour].sort((a, b) => a - b),
                      })
                    }
                  />
                );
              })}
            </View>
          ))}
        </View>
      </Field>
      <Select
        testID="shared-minute"
        label={t("routines.form.minute")}
        value={String(minute)}
        options={MINUTES}
        onChange={(next) => onChange({ minute: Number(next) })}
      />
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
  return (
    <View className="gap-1.5">
      <Select
        testID="month-day"
        label={t("routines.form.monthDay")}
        value={String(value)}
        options={[{ value: "last", label: t("routines.form.lastDay") }, ...numbers(31)]}
        onChange={(next) => onChange(next === "last" ? "last" : Number(next))}
      />
      {value !== "last" && value > 28 ? (
        <Note>{t("routines.form.shortMonths", { count: value })}</Note>
      ) : null}
    </View>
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
  const longest = monthLength(draft.month);
  const day = draft.monthDay === "last" ? longest : Math.min(draft.monthDay, longest);
  const months = Array.from({ length: 12 }, (_, i) => ({
    value: String(i + 1),
    label: monthName(i + 1, i18n.language),
  }));
  return (
    <View className="gap-1.5">
      <View className="flex-row gap-2">
        <View className="flex-2">
          <Select
            testID="year-month"
            label={t("routines.form.month")}
            value={String(draft.month)}
            options={months}
            onChange={(next) => onChange({ month: Number(next) })}
          />
        </View>
        <View className="flex-1">
          <Select
            testID="year-day"
            label={t("routines.form.day")}
            value={String(day)}
            options={numbers(longest)}
            onChange={(next) => onChange({ monthDay: Number(next) })}
          />
        </View>
      </View>
      {draft.month === 2 && day === 29 ? <Note>{t("routines.form.leapYears")}</Note> : null}
    </View>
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
  const bad = value.trim() !== "" && !cronFields(value);
  return (
    <TextField
      testID="line"
      label={t("routines.form.line")}
      hint={t("routines.form.lineNote")}
      error={bad ? t("routines.form.problem.line") : undefined}
      value={value}
      onChangeText={onChange}
      maxLength={120}
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      placeholder="0 9 1 * *"
    />
  );
}
