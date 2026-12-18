import { twelveHourClock } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Select } from "@novogent/ui/components/select";
import { cn } from "@novogent/ui/lib/utils";
import { useMemo } from "react";

const pad = (n: number) => String(n).padStart(2, "0");
const MINUTES = Array.from({ length: 60 }, (_, m) => ({ value: pad(m), label: pad(m) }));
const SEGMENT = "h-11 w-auto gap-1.5 rounded-lg bg-fill-1 px-3 text-body tabular-nums";

/**
 * A time of day as minutes from midnight, picked as an hour, any minute from 00 to 59 and, where the
 * language reads a 12-hour clock, its half of the day. It replaces `<input type="time">`, whose
 * picker the browser draws (the `native-picker` validator). `labelledBy` names the whole field.
 */
export function TimeField({
  minutes,
  onChange,
  labelledBy,
  name,
  id,
  disabled,
  className,
}: {
  minutes: number;
  onChange: (minutes: number) => void;
  labelledBy?: string;
  /** Names the parts `<name>-hour`, `<name>-minute` and `<name>-half`. */
  name?: string;
  /** Goes on the hour, so a `<label htmlFor>` click lands on the field's first part. */
  id?: string;
  disabled?: boolean;
  /** Classes for each part, merged over its field look. */
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const twelve = twelveHourClock(locale);
  const hour = Math.floor(minutes / 60) % 24;
  const minute = minutes % 60;
  const pm = hour >= 12;

  const hours = useMemo(
    () =>
      twelve
        ? Array.from({ length: 12 }, (_, h) => ({ value: pad(h), label: String(h === 0 ? 12 : h) }))
        : Array.from({ length: 24 }, (_, h) => ({ value: pad(h), label: pad(h) })),
    [twelve],
  );
  const halves = useMemo(() => {
    const say = new Intl.DateTimeFormat(locale, { hour: "numeric", hour12: true, timeZone: "UTC" });
    const period = (h: number) =>
      say.formatToParts(Date.UTC(2000, 0, 3, h)).find((part) => part.type === "dayPeriod")?.value ??
      "";
    return [
      { value: "am", label: period(9) },
      { value: "pm", label: period(21) },
    ] as const;
  }, [locale]);

  const set = (nextHour: number, nextMinute: number) => onChange(nextHour * 60 + nextMinute);

  return (
    <div role="group" aria-labelledby={labelledBy} className="flex flex-wrap items-center gap-1.5">
      <Select
        id={id}
        name={name && `${name}-hour`}
        aria-label={t("common.time.hour")}
        value={pad(twelve ? hour % 12 : hour)}
        options={hours}
        disabled={disabled}
        onValueChange={(next) => set(Number(next) + (twelve && pm ? 12 : 0), minute)}
        className={cn(SEGMENT, className)}
      />
      <span aria-hidden className="text-body text-ink-2">
        :
      </span>
      <Select
        name={name && `${name}-minute`}
        aria-label={t("common.time.minute")}
        value={pad(minute)}
        options={MINUTES}
        disabled={disabled}
        onValueChange={(next) => set(hour, Number(next))}
        className={cn(SEGMENT, className)}
      />
      {twelve ? (
        <Select
          name={name && `${name}-half`}
          aria-label={t("common.time.half")}
          value={pm ? "pm" : "am"}
          options={halves}
          disabled={disabled}
          onValueChange={(next) => set((hour % 12) + (next === "pm" ? 12 : 0), minute)}
          className={cn(SEGMENT, "ms-1.5", className)}
        />
      ) : null}
    </div>
  );
}
