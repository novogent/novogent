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
function Gauge({ left, wide = false }: { left: number; wide?: boolean }) {
  const { t } = useTranslation();
  const warm = left < PLAN_LOW_BELOW;
  return (
    <span
      role="img"
      aria-label={t("accounts.plan.gauge", { left })}
      className={`relative h-1.5 shrink-0 overflow-hidden rounded-full bg-fill-3 ${wide ? "w-full" : "w-6"}`}
    >
      <span
        className={`absolute inset-y-0 left-0 rounded-full ${warm ? "bg-warning" : "bg-success"}`}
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

/** Each window of a plan with its own bar: "This week", "Opus, this week", "API key quota". */
export function PlanWindows({ windows }: { windows: PlanWindow[] }) {
  const { t } = useTranslation();
  const resetText = useResetText();
  const now = new Date();
  const nameOf = (w: PlanWindow) => {
    const period = w.period ? t(`accounts.window.${w.period}`) : w.label;
    if (!w.family) return period;
    return w.period ? t("accounts.window.family", { family: w.family, period }) : w.family;
  };
  return (
    <ul className="space-y-3">
      {windows.map((w, index) => {
        const left = t("accounts.window.left", { left: w.left });
        return (
          <li key={`${w.label}-${index}`} className="space-y-1.5">
            <div className="flex items-baseline gap-2 text-footnote">
              <span className="min-w-0 flex-1 truncate font-medium">{nameOf(w)}</span>
              <span className="shrink-0 text-ink-2 tabular-nums">
                {w.resetsAt
                  ? t("accounts.plan.line", {
                      lead: left,
                      reset: resetText(resetWhen(w.resetsAt, now)),
                    })
                  : left}
              </span>
            </div>
            <Gauge left={w.left} wide />
          </li>
        );
      })}
    </ul>
  );
}
