import type { PlanWindow } from "@novogent/api/schemas/accounts";
import {
  daysBetween,
  PLAN_LOW_BELOW,
  planSummary,
  resetWhen,
  type ResetWhen,
} from "@novogent/core";
import { useTranslation } from "@novogent/i18n";

import { useFormat } from "./format";

/** "resets in 12 min", "resets 5 PM", "resets tomorrow", "resets Tue". */
export function useResetText() {
  const { t } = useTranslation();
  const format = useFormat();
  return (when: ResetWhen): string => {
    switch (when.kind) {
      case "minutes":
        return t("accounts.plan.resetsMinutes", { count: when.minutes });
      case "today":
        return t("accounts.plan.resetsToday", { time: format.time(when.at) });
      case "tomorrow":
        return t("accounts.plan.resetsTomorrow");
      case "weekday":
        return t("accounts.plan.resetsDay", { day: format.weekday(when.at) });
      case "date":
        return t("accounts.plan.resetsDay", { day: format.day(when.at) });
    }
  };
}

/** A time later today, else the weekday: when a resting service or model is back. */
export function useBackAt() {
  const format = useFormat();
  return (at: Date) => (daysBetween(new Date(), at) <= 0 ? format.time(at) : format.weekday(at));
}

/** A small bar of what is left; it turns warm once the plan runs low. */
export function Gauge({ left, className = "w-6" }: { left: number; className?: string }) {
  const { t } = useTranslation();
  const warm = left < PLAN_LOW_BELOW;
  return (
    <span
      role="img"
      aria-label={t("accounts.plan.gauge", { left })}
      className={`relative block h-1.5 shrink-0 overflow-hidden rounded-full bg-fill-3 ${className}`}
    >
      <span
        className={`absolute inset-y-0 start-0 rounded-full ${warm ? "bg-warning" : "bg-success"}`}
        style={{ width: `${Math.max(4, left)}%` }}
      />
    </span>
  );
}

/** "Plenty left this week · resets Tue", "12% left · resets 5 PM", "All used", beside a gauge. */
export function PlanLine({
  plan,
  restingUntil,
}: {
  plan: PlanWindow[];
  restingUntil: Date | null;
}) {
  const { t } = useTranslation();
  const resetText = useResetText();
  const backAt = useBackAt();

  if (restingUntil) {
    return <span>{t("accounts.plan.resting", { time: backAt(restingUntil) })}</span>;
  }
  const summary = planSummary(plan, new Date());
  if (!summary) return null;

  const lead =
    summary.level === "empty"
      ? t("accounts.plan.empty")
      : summary.level === "low"
        ? t("accounts.plan.low", { left: summary.left })
        : summary.level === "plenty"
          ? summary.period
            ? t(`accounts.plan.plenty_${summary.period}`)
            : t("accounts.plan.plenty")
          : summary.period
            ? t(`accounts.plan.some_${summary.period}`, { left: summary.left })
            : t("accounts.plan.some", { left: summary.left });
  const reset = summary.reset ? resetText(summary.reset) : null;

  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <Gauge left={summary.left} />
      <span className="truncate">{reset ? t("accounts.plan.line", { lead, reset }) : lead}</span>
    </span>
  );
}

/** A window's name: "This week", "Opus, this week", or Hermes's own label. */
export function useWindowName() {
  const { t } = useTranslation();
  return (w: PlanWindow) => {
    const period = w.period ? t(`accounts.window.${w.period}`) : w.label;
    if (!w.family) return period;
    return w.period ? t("accounts.window.family", { family: w.family, period }) : w.family;
  };
}

/**
 * Each window of a plan ("This week", "Opus, this week", "API key quota"): what is left over a bar
 * of it, then what is used and when it starts again.
 */
export function PlanWindows({
  windows,
  className = "space-y-3",
}: {
  windows: PlanWindow[];
  className?: string;
}) {
  const { t } = useTranslation();
  const resetText = useResetText();
  const now = new Date();
  const nameOf = useWindowName();
  return (
    <ul className={className}>
      {windows.map((w, index) => (
        <li key={`${w.label}-${index}`} className="min-w-0 space-y-1">
          <div className="flex items-baseline gap-2 text-footnote">
            <span className="min-w-0 flex-1 truncate">{nameOf(w)}</span>
            <span className="shrink-0 font-medium tabular-nums">
              {t("accounts.window.left", { left: w.left })}
            </span>
          </div>
          <Gauge left={w.left} className="w-full" />
          <div className="flex items-baseline justify-between gap-2 text-caption text-ink-2 tabular-nums">
            <span>{t("accounts.window.used", { used: 100 - w.left })}</span>
            {w.resetsAt ? (
              <span className="truncate first-letter:uppercase">
                {resetText(resetWhen(w.resetsAt, now))}
              </span>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
