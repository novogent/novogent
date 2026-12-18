import { addDays, spanDays, weekOrder } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { Popover, PopoverContent, PopoverTrigger } from "@novogent/ui/components/popover";
import { useDialogContainer } from "@novogent/ui/hooks/use-dialog-container";
import { IconButton } from "@novogent/ui/components/button";
import { fieldClass } from "@novogent/ui/components/field";
import { cn } from "@novogent/ui/lib/utils";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

const pad = (n: number) => String(n).padStart(2, "0");
const parts = (key: string) => {
  const [y = 1970, mo = 1, d = 1] = key.split("-").map(Number);
  return { y, mo, d };
};
// A `YYYY-MM-DD` key as an instant to format in UTC, so no zone moves it to another day.
const keyDate = (key: string) => {
  const { y, mo, d } = parts(key);
  return Date.UTC(y, mo - 1, d);
};
const isKey = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value);

/** The same day `count` months away, or that month's last day when it is shorter. */
function addMonths(key: string, count: number) {
  const { y, mo, d } = parts(key);
  const first = new Date(Date.UTC(y, mo - 1 + count, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}

/**
 * A calendar day as `YYYY-MM-DD`, picked from a month grid in a popover. It replaces
 * `<input type="date">`, whose calendar the browser draws (the `native-picker` validator). The grid
 * follows the date-picker keyboard pattern: arrows move a day or a week, Home and End go to the
 * week's ends, Page Up and Page Down move a month (a year with Shift). Days before `min` are off.
 */
export function DateField({
  value,
  onChange,
  min,
  id,
  labelledBy,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  /** Goes on the button, so a click on a `<label htmlFor>` opens it. */
  id?: string;
  /** The label's id: the button reads as the label followed by the date it holds. */
  labelledBy?: string;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language;
  const layer = useDialogContainer();
  const [open, setOpen] = useState(false);
  const today = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  })();
  const start = isKey(value) ? value : (min ?? today);
  const [focus, setFocus] = useState(start);
  const moved = useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  const chosen = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const valueId = useId();

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus]);

  const shown = new Intl.DateTimeFormat(locale, {
    weekday: "short",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const long = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const monthTitle = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(keyDate(focus));
  const weekday = (format: "narrow" | "long") =>
    new Intl.DateTimeFormat(locale, { weekday: format, timeZone: "UTC" });
  const order = weekOrder(locale);
  const days = spanDays(focus, "month", locale);
  const weeks = Array.from({ length: days.length / 7 }, (_, w) => days.slice(w * 7, w * 7 + 7));
  const off = (key: string) => min !== undefined && key < min;

  const move = (key: string) => {
    moved.current = true;
    setFocus(key);
  };
  const pick = (key: string) => {
    if (off(key)) return;
    onChange(key);
    setOpen(false);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const ahead = getComputedStyle(event.currentTarget).direction === "rtl" ? -1 : 1;
    const column = order.indexOf(new Date(keyDate(focus)).getUTCDay() as (typeof order)[number]);
    const step: Record<string, () => string> = {
      ArrowRight: () => addDays(focus, ahead),
      ArrowLeft: () => addDays(focus, -ahead),
      ArrowDown: () => addDays(focus, 7),
      ArrowUp: () => addDays(focus, -7),
      Home: () => addDays(focus, -column),
      End: () => addDays(focus, 6 - column),
      PageDown: () => addMonths(focus, event.shiftKey ? 12 : 1),
      PageUp: () => addMonths(focus, event.shiftKey ? -12 : -1),
    };
    const next = step[event.key];
    if (!next) return;
    event.preventDefault();
    move(next());
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setFocus(start);
        setOpen(next);
      }}
    >
      <PopoverTrigger
        ref={layer.ref}
        id={id}
        aria-labelledby={labelledBy ? `${labelledBy} ${valueId}` : undefined}
        className={cn(
          fieldClass,
          "flex h-12 items-center justify-between gap-2 text-start data-popup-open:bg-fill-2",
          className,
        )}
      >
        <span id={valueId} className="min-w-0 truncate">
          {isKey(value) ? shown.format(keyDate(value)) : ""}
        </span>
        <CalendarDays aria-hidden className="size-4.5 shrink-0 text-ink-2" strokeWidth={2} />
      </PopoverTrigger>
      <PopoverContent
        container={layer.container}
        initialFocus={chosen}
        aria-labelledby={titleId}
        className="w-auto p-3"
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <IconButton
            label={t("common.date.previousMonth")}
            onClick={() => setFocus(addMonths(focus, -1))}
          >
            <ChevronLeft aria-hidden className="rtl:rotate-180" strokeWidth={2} />
          </IconButton>
          <p
            id={titleId}
            aria-live="polite"
            className="text-subhead font-semibold first-letter:uppercase"
          >
            {monthTitle}
          </p>
          <IconButton
            label={t("common.date.nextMonth")}
            onClick={() => setFocus(addMonths(focus, 1))}
          >
            <ChevronRight aria-hidden className="rtl:rotate-180" strokeWidth={2} />
          </IconButton>
        </div>
        <div ref={grid} role="grid" aria-labelledby={titleId} onKeyDown={onKeyDown}>
          <div role="row" className="grid grid-cols-7">
            {order.map((n) => (
              // 4 Jan 1970 was a Sunday, so weekday n is that date plus n.
              <span
                key={n}
                role="columnheader"
                aria-label={weekday("long").format(Date.UTC(1970, 0, 4 + n))}
                className="grid h-8 place-items-center text-caption text-ink-3"
              >
                {weekday("narrow").format(Date.UTC(1970, 0, 4 + n))}
              </span>
            ))}
          </div>
          {weeks.map((week) => (
            <div key={week[0]?.key} role="row" className="grid grid-cols-7">
              {week.map((day) => {
                const selected = day.key === value;
                return (
                  <span key={day.key} role="gridcell" aria-selected={selected}>
                    <button
                      ref={day.key === focus ? chosen : undefined}
                      type="button"
                      data-day={day.key}
                      tabIndex={day.key === focus ? 0 : -1}
                      aria-label={long.format(keyDate(day.key))}
                      aria-current={day.key === today ? "date" : undefined}
                      aria-disabled={off(day.key) || undefined}
                      onClick={() => pick(day.key)}
                      onFocus={() => {
                        if (day.key !== focus) setFocus(day.key);
                      }}
                      className={cn(
                        "pressable grid size-11 place-items-center rounded-full text-subhead tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                        selected
                          ? "bg-accent font-semibold text-accent-ink"
                          : day.key === today
                            ? "font-semibold text-accent hover:bg-fill-2"
                            : day.inMonth
                              ? "text-ink hover:bg-fill-2"
                              : "text-ink-3 hover:bg-fill-2",
                        off(day.key) &&
                          "cursor-default text-ink-3 line-through hover:bg-transparent",
                      )}
                    >
                      {Number(day.key.slice(8))}
                    </button>
                  </span>
                );
              })}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
