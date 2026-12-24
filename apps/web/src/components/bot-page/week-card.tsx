import { busiestDay, dateFormat, summarizeWeek, type WeekDay } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import { useServerZone } from "@novogent/core/queries";
import { orpc } from "@/utils/orpc";

const BAR_PX = 44;

/**
 * The week with a Bot at a glance: how often the person wrote to it, on which days, what it cost
 * this month and the work it reached for most. Nothing at all until something happened this week.
 */
export function WeekCard({ botId, name }: { botId: string; name: string }) {
  const { t, i18n } = useTranslation();
  const week = useQuery({
    ...orpc.botAdmin.week.queryOptions({ input: { botId } }),
    meta: { ownErrorState: true },
    staleTime: 5 * 60_000,
    retry: false,
  });
  const zone = useServerZone();
  const summary = week.data ? summarizeWeek(week.data, Date.now(), zone) : null;
  if (!summary) return null;

  const language = i18n.resolvedLanguage ?? i18n.language;
  const money = new Intl.NumberFormat(language, {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: summary.month && summary.month.amount < 100 ? 2 : 0,
  });

  return (
    <section aria-labelledby="bot-week" className="animate-rise">
      <h2 id="bot-week" className="mb-2 px-4 text-footnote font-semibold text-ink-2">
        {t("botPage.week.title")}
      </h2>
      <div className="card px-4 pt-3.5 pb-4">
        <div className="flex items-start justify-between gap-4">
          <p className="min-w-0">
            <span className="text-title tabular-nums">
              {new Intl.NumberFormat(language).format(summary.messages)}
            </span>
            <span className="ms-1.5 text-subhead text-ink-2">
              {t("botPage.week.messages", { count: summary.messages })}
            </span>
          </p>
          {summary.month ? (
            <p
              className="shrink-0 text-end"
              title={summary.month.estimated ? t("botPage.week.estimate") : undefined}
            >
              <span className="block text-subhead font-medium tabular-nums">
                {summary.month.estimated ? <span className="text-ink-2">≈ </span> : null}
                {summary.month.amount < 0.01
                  ? `< ${money.format(0.01)}`
                  : money.format(summary.month.amount)}
              </span>
              <span className="block text-caption text-ink-2">{t("botPage.week.thisMonth")}</span>
            </p>
          ) : null}
        </div>

        <Bars days={summary.days} name={name} language={language} />

        {summary.kinds.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-1.5 pt-3 hairline-t">
            <span className="w-full pb-0.5 text-caption text-ink-2">
              {t("botPage.week.mostUsed")}
            </span>
            {summary.kinds.map((kind) => (
              <span
                key={kind.kind}
                className="inline-flex h-7 items-center gap-1.5 rounded-full bg-fill-2 px-2.5 text-footnote text-ink-2"
              >
                {t(`botPage.kinds.${kind.kind}`)}
                <span className="text-ink tabular-nums">{kind.count}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Seven columns, one a day, today's in the Bot's colour. */
function Bars({ days, name, language }: { days: WeekDay[]; name: string; language: string }) {
  const { t } = useTranslation();
  const most = Math.max(1, ...days.map((day) => day.messages));
  const busiest = busiestDay(days);
  const weekday = (at: number, style: "narrow" | "long") =>
    dateFormat(language, { weekday: style }).format(at);
  return (
    <div
      role="img"
      aria-label={t("botPage.week.chart", {
        name,
        day: busiest ? weekday(busiest.at, "long") : "",
        count: busiest?.messages ?? 0,
      })}
      className="mt-3 grid grid-cols-7 gap-2"
    >
      {days.map((day, index) => {
        const today = index === days.length - 1;
        const height = day.messages ? Math.max(6, Math.round((day.messages / most) * BAR_PX)) : 4;
        return (
          <div key={day.key} className="flex flex-col items-center gap-1.5">
            <div className="flex w-full items-end justify-center" style={{ height: BAR_PX }}>
              <span
                className={`block w-full max-w-6 origin-bottom animate-rise rounded-sm ${!day.messages ? "bg-fill-3" : today ? "bg-accent" : "bg-[color-mix(in_oklab,var(--ng-accent)_35%,transparent)]"}`}
                style={{ height, animationDelay: `${80 + index * 35}ms` }}
              />
            </div>
            <span
              aria-hidden
              className={`text-caption ${today ? "font-medium text-ink" : "text-ink-2"}`}
            >
              {weekday(day.at, "narrow")}
            </span>
          </div>
        );
      })}
    </div>
  );
}
