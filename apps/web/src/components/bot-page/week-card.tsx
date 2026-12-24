import { useBotWeek } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

const BAR_PX = 44;

type Week = NonNullable<ReturnType<typeof useBotWeek>>;

/**
 * The week with a Bot at a glance: how often the person wrote to it, on which days, what it cost
 * this month and the work it reached for most. Nothing at all until something happened this week.
 */
export function WeekCard({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  const week = useBotWeek(botId, name);
  if (!week) return null;
  const { month } = week;
  return (
    <section aria-labelledby="bot-week" className="animate-rise">
      <h2 id="bot-week" className="mb-2 px-4 text-footnote font-semibold text-ink-2">
        {t("botPage.week.title")}
      </h2>
      <div className="card px-4 pt-3.5 pb-4">
        <div className="flex items-start justify-between gap-4">
          <p className="min-w-0">
            <span className="text-title tabular-nums">{week.count}</span>
            <span className="ms-1.5 text-subhead text-ink-2">{week.messages}</span>
          </p>
          {month ? (
            <p
              className="shrink-0 text-end"
              title={month.estimated ? t("botPage.week.estimate") : undefined}
            >
              <span className="block text-subhead font-medium tabular-nums">
                {month.estimated ? <span className="text-ink-2">≈ </span> : null}
                {month.amount}
              </span>
              <span className="block text-caption text-ink-2">{t("botPage.week.thisMonth")}</span>
            </p>
          ) : null}
        </div>

        <Bars days={week.days} chart={week.chart} />

        {week.kinds.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 pt-3 hairline-t">
            <span className="w-full pb-0.5 text-caption text-ink-2">
              {t("botPage.week.mostUsed")}
            </span>
            {week.kinds.map(({ kind, label, count }) => (
              <span
                key={kind}
                className="inline-flex h-7 items-center gap-1.5 rounded-full bg-fill-2 px-2.5 text-footnote text-ink-2"
              >
                {label}
                <span className="text-ink tabular-nums">{count}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Seven columns, one a day, today's in the Bot's colour. */
function Bars({ days, chart }: Pick<Week, "days" | "chart">) {
  return (
    <div role="img" aria-label={chart} className="mt-3 grid grid-cols-7 gap-2">
      {days.map(({ key, letter, share, today }, index) => {
        const height = share ? Math.max(6, Math.round(share * BAR_PX)) : 4;
        return (
          <div key={key} className="flex flex-col items-center gap-1.5">
            <div className="flex w-full items-end justify-center" style={{ height: BAR_PX }}>
              <span
                className={`block w-full max-w-6 origin-bottom animate-rise rounded-sm ${!share ? "bg-fill-3" : today ? "bg-accent" : "bg-[color-mix(in_oklab,var(--ng-accent)_35%,transparent)]"}`}
                style={{ height, animationDelay: `${80 + index * 35}ms` }}
              />
            </div>
            <span
              aria-hidden
              className={`text-caption ${today ? "font-medium text-ink" : "text-ink-2"}`}
            >
              {letter}
            </span>
          </div>
        );
      })}
    </div>
  );
}
