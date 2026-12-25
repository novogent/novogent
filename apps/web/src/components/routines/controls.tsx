import { dayPreset, EVERY_DAY, WEEKDAYS, WEEKENDS, weekdayName, weekOrder } from "@novogent/core";
import type { Weekday } from "@novogent/api/schemas/routines";
import { useTranslation } from "@novogent/i18n";
import { Input } from "@novogent/ui/components/field";
import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";

import { lineKey } from "@/lib/arrow-keys";

/**
 * A labelled part of a form, its label set like the shared field's. `labelFor` ties the label to
 * one control; a group names itself. The form spaces one part from the next. `hint` is a few words at
 * the label's end; a sentence goes in `note`, under the control.
 */
export function Field({
  label,
  labelFor,
  labelId,
  hint,
  note,
  children,
}: {
  label: string;
  labelFor?: string;
  labelId?: string;
  hint?: ReactNode;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-3 px-4">
        {labelFor ? (
          <label htmlFor={labelFor} id={labelId} className="text-footnote font-semibold text-ink-2">
            {label}
          </label>
        ) : (
          <h3 id={labelId} className="text-footnote font-semibold text-ink-2">
            {label}
          </h3>
        )}
        {hint}
      </div>
      {children}
      {note ? <p className="px-4 text-footnote text-pretty text-ink-2">{note}</p> : null}
    </section>
  );
}

/**
 * One choice of a few, as a row of pills (`radiogroup`): Tab reaches the chosen one, the arrow
 * keys move the choice.
 */
export function Choices<T extends string | number>({
  label,
  labelledBy,
  value,
  options,
  onChange,
  wrap = true,
}: {
  label?: string;
  labelledBy?: string;
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (value: T) => void;
  wrap?: boolean;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );
  const move = (event: KeyboardEvent, at: number) => {
    const key = lineKey(event);
    const step =
      key === "ArrowRight" || key === "ArrowDown"
        ? 1
        : key === "ArrowLeft" || key === "ArrowUp"
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const next = (at + step + options.length) % options.length;
    const option = options[next];
    if (!option) return;
    onChange(option.value);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-labelledby={labelledBy}
      className={`flex gap-2 ${wrap ? "flex-wrap" : ""}`}
    >
      {options.map((option, i) => {
        const on = i === index;
        return (
          <button
            key={String(option.value)}
            ref={(element) => {
              refs.current[i] = element;
            }}
            type="button"
            role="radio"
            data-value={String(option.value)}
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            title={option.title}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => move(event, i)}
            className={`pressable min-h-11 rounded-full px-4 text-subhead font-medium transition-colors duration-200 ${on ? "bg-accent text-accent-ink" : "bg-fill-2 text-ink hover:bg-fill-3"}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** The days a routine runs on: quick picks for the usual sets, then each day on its own. */
export function DayPicker({
  days,
  single,
  labelledBy,
  onChange,
}: {
  days: readonly Weekday[];
  single: boolean;
  labelledBy: string;
  onChange: (days: Weekday[]) => void;
}) {
  const { t, i18n } = useTranslation();
  const order = weekOrder(i18n.language);
  if (single) {
    return (
      <Choices
        labelledBy={labelledBy}
        value={days[0] ?? order[0] ?? 1}
        onChange={(day) => onChange([day])}
        options={order.map((day) => ({
          value: day,
          label: weekdayName(day, i18n.language, "short"),
          title: weekdayName(day, i18n.language),
        }))}
      />
    );
  }
  const preset = dayPreset(days);
  const quick = [
    { key: "everyday", label: t("routines.form.everyDay"), days: EVERY_DAY },
    { key: "weekdays", label: t("routines.form.weekdays"), days: WEEKDAYS },
    { key: "weekends", label: t("routines.form.weekends"), days: WEEKENDS },
  ] as const;
  return (
    <div role="group" aria-labelledby={labelledBy} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {quick.map((option) => (
          <button
            key={option.key}
            type="button"
            data-days={option.key}
            aria-pressed={preset === option.key}
            onClick={() => onChange([...option.days])}
            className={`pressable min-h-11 rounded-full px-4 text-subhead font-medium transition-colors duration-200 ${preset === option.key ? "bg-accent text-accent-ink" : "bg-fill-2 text-ink hover:bg-fill-3"}`}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {order.map((day) => {
          const on = days.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              aria-label={weekdayName(day, i18n.language)}
              title={weekdayName(day, i18n.language)}
              onClick={() =>
                onChange(on ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b))
              }
              className={`pressable h-11 rounded-full text-footnote font-semibold transition-colors duration-200 ${on ? "bg-accent text-accent-ink" : "bg-fill-2 text-ink-2 hover:bg-fill-3"}`}
            >
              {weekdayName(day, i18n.language, "narrow")}
            </button>
          );
        })}
      </div>
    </div>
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
  const id = useId();
  const note = useId();
  return (
    <Field label={t("routines.form.check")} labelFor={id}>
      <Input
        id={id}
        data-field="check"
        value={value}
        maxLength={600}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-describedby={note}
        placeholder={t("routines.form.checkHint")}
        className="font-mono"
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={note} className="px-1 text-footnote text-pretty text-ink-2">
        {changed
          ? t("routines.form.checkChanged")
          : t("routines.form.checkNote", { name: botName })}
      </p>
    </Field>
  );
}
