import type { PlanWindow } from "@novogent/api/schemas/accounts";
import { PLAN_LOW_BELOW, resetWhen } from "@novogent/core";
import { useBackAt, usePlanWords, useResetText, useWindowName } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

/** The chat and the company pages read it from here. */
export { useBackAt };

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
  const words = usePlanWords()(plan);
  const backAt = useBackAt();

  if (restingUntil) {
    return <span>{t("accounts.plan.resting", { time: backAt(restingUntil) })}</span>;
  }
  if (!words) return null;

  return (
    <span className="flex min-w-0 items-center gap-1.5">
      <Gauge left={words.left} />
      <span className="truncate">{words.words}</span>
    </span>
  );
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
