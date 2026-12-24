import type { Weekday } from "@novogent/api/schemas/routines";
import { dayPreset, EVERY_DAY, WEEKDAYS, WEEKENDS, weekdayName, weekOrder } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Field as TextField } from "@novogent/ui-native/components/field";
import { Pressable } from "@novogent/ui-native/components/pressable";
import { Text } from "@novogent/ui-native/components/text";
import type { ReactNode } from "react";
import { View } from "react-native";

/** A labelled part of a form. The form spaces one part from the next. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  /** Said at the label's end, such as what is still wrong. */
  hint?: string | null;
  children: ReactNode;
}) {
  return (
    <View className="gap-1.5">
      <View className="flex-row flex-wrap items-baseline justify-between gap-x-3">
        <Text size="subhead" strong className="shrink">
          {label}
        </Text>
        {hint ? (
          <Text size="footnote" tone="danger" accessibilityLiveRegion="polite">
            {hint}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** A pill that is on or off, or the chosen one of its row. */
export function Pill({
  label,
  name,
  on,
  role = "button",
  onPress,
  testID,
}: {
  label: string;
  /** What a screen reader says when the pill's words are short. */
  name?: string;
  on: boolean;
  role?: "button" | "radio";
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityLabel={name ?? label}
      accessibilityState={role === "radio" ? { checked: on } : { selected: on }}
      onPress={onPress}
      className={`min-h-control-md justify-center rounded-full px-4 py-1.5 ${on ? "bg-accent" : "bg-fill-2"}`}
    >
      <Text size="subhead" strong tone={on ? "accent-ink" : "ink"}>
        {label}
      </Text>
    </Pressable>
  );
}

/** One choice of a few, as a row of pills that wraps. */
export function Choices<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string; title?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      className="flex-row flex-wrap gap-2"
    >
      {options.map((option) => (
        <Pill
          key={String(option.value)}
          testID={`choice-${String(option.value)}`}
          role="radio"
          label={option.label}
          name={option.title}
          on={option.value === value}
          onPress={() => onChange(option.value)}
        />
      ))}
    </View>
  );
}

/** A small round or wide cell that is on or off, one of a grid. */
export function Cell({
  label,
  name,
  on,
  onPress,
  testID,
}: {
  label: string;
  name: string;
  on: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <View className="flex-1">
      <Pressable
        testID={testID}
        accessibilityLabel={name}
        accessibilityState={{ selected: on }}
        onPress={onPress}
        className={`min-h-control-md items-center justify-center rounded-full ${on ? "bg-accent" : "bg-fill-2"}`}
      >
        <Text
          size="footnote"
          strong
          tone={on ? "accent-ink" : "ink-2"}
          className="text-center tabular-nums"
        >
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

/** The days a routine runs on: quick picks for the usual sets, then each day on its own. */
export function DayPicker({
  days,
  single,
  label,
  onChange,
}: {
  days: readonly Weekday[];
  single: boolean;
  label: string;
  onChange: (days: Weekday[]) => void;
}) {
  const { t, i18n } = useTranslation();
  const order = weekOrder(i18n.language);
  if (single)
    return (
      <Choices
        label={label}
        value={days[0] ?? order[0] ?? 1}
        onChange={(day) => onChange([day])}
        options={order.map((day) => ({
          value: day,
          label: weekdayName(day, i18n.language, "short"),
          title: weekdayName(day, i18n.language),
        }))}
      />
    );
  const preset = dayPreset(days);
  const quick = [
    { key: "everyday", label: t("routines.form.everyDay"), days: EVERY_DAY },
    { key: "weekdays", label: t("routines.form.weekdays"), days: WEEKDAYS },
    { key: "weekends", label: t("routines.form.weekends"), days: WEEKENDS },
  ] as const;
  return (
    <View accessibilityLabel={label} className="gap-3">
      <View className="flex-row flex-wrap gap-2">
        {quick.map((option) => (
          <Pill
            key={option.key}
            testID={`days-${option.key}`}
            label={option.label}
            on={preset === option.key}
            onPress={() => onChange([...option.days])}
          />
        ))}
      </View>
      <View className="flex-row gap-1">
        {order.map((day) => {
          const on = days.includes(day);
          return (
            <Cell
              key={day}
              testID={`day-${day}`}
              label={weekdayName(day, i18n.language, "narrow")}
              name={weekdayName(day, i18n.language)}
              on={on}
              onPress={() =>
                onChange(on ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b))
              }
            />
          );
        })}
      </View>
    </View>
  );
}

/** The file a routine runs before its Bot, with its arguments, as one line. */
export function CheckField({
  value,
  onChange,
  botName,
  changed = false,
}: {
  value: string;
  onChange: (value: string) => void;
  botName: string;
  /** The file is not the one that was set any more; saving sets the one there now. */
  changed?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <TextField
      testID="routine-check"
      label={t("routines.form.check")}
      hint={
        changed ? t("routines.form.checkChanged") : t("routines.form.checkNote", { name: botName })
      }
      value={value}
      onChangeText={onChange}
      maxLength={600}
      autoComplete="off"
      autoCapitalize="none"
      autoCorrect={false}
      spellCheck={false}
      placeholder={t("routines.form.checkHint")}
    />
  );
}

/** What a form's main button does, or why it did not work, in a line over it. */
export function FooterNote({ failure, note }: { failure?: string | null; note?: string | null }) {
  const text = failure ?? note;
  if (!text) return null;
  return (
    <Text
      testID={failure ? "form-failure" : "form-note"}
      size="footnote"
      tone={failure ? "danger" : "ink-2"}
      accessibilityRole={failure ? "alert" : undefined}
      accessibilityLiveRegion="polite"
      className="pb-2.5 text-center"
    >
      {text}
    </Text>
  );
}
