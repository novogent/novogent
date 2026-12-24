import {
  USAGE_WINDOWS,
  type UsageHistory,
  type UsageLine,
  type UsageWindow,
} from "@novogent/api/schemas/budget";
import { joinList, useTranslation } from "@novogent/i18n";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { cn } from "@novogent/ui/lib/utils";

import { SpendBars } from "@/components/company/budget";
import { Page } from "@/components/page";
import { ListGroup, Row } from "@/components/settings/list";
import { PlanLimits } from "@/components/settings/plan-limits";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { useServerDaysNote } from "@novogent/core/queries";
import { useBotNames } from "@/lib/use-bot-names";
import { useNumbers } from "@/lib/use-numbers";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/company/usage")({
  // A plain check rather than zod: route options load with the app shell, the component later.
  validateSearch: (search: Record<string, unknown>): { days?: UsageWindow } => {
    const days = Number(search.days);
    return { days: days === 7 || days === 90 ? days : undefined };
  },
  component: UsageScreen,
});

/**
 * The company's usage over the last 7, 30 or 90 days (the period is in the address): the total,
 * the cost per day, and the cost and tokens per model service, model and Bot.
 */
function UsageScreen() {
  const { t } = useTranslation();
  const { days = 30 } = Route.useSearch();
  const usage = useQuery({
    ...orpc.budget.usage.queryOptions({ input: { days } }),
    placeholderData: keepPreviousData,
    meta: { ownErrorState: true },
  });

  return (
    <Page
      title={t("company.usage.title")}
      intro={t("company.usage.intro")}
      back={{ to: "/company/budget" }}
    >
      {/* What is left now, which the period below does not change. */}
      <PlanLimits />
      <nav aria-label={t("company.usage.period")} className="flex gap-1 rounded-lg bg-fill-1 p-1">
        {USAGE_WINDOWS.map((window) => (
          <Link
            key={window}
            to="/company/usage"
            search={window === 30 ? {} : { days: window }}
            replace
            data-days={window}
            aria-current={window === days ? "page" : undefined}
            className={cn(
              "pressable flex h-11 flex-1 items-center justify-center rounded-md text-subhead font-medium",
              window === days ? "bg-elevated text-ink shadow-float" : "text-ink-2",
            )}
          >
            {t("company.usage.days", { count: window })}
          </Link>
        ))}
      </nav>
      {usage.isPending ? (
        <ListSkeleton label={t("common.loading")} rows={4} />
      ) : usage.isError ? (
        <LoadError
          message={t("company.usage.loadError")}
          retry={t("common.retry")}
          onRetry={() => void usage.refetch()}
        />
      ) : (
        <Usage usage={usage.data} busy={usage.isPlaceholderData} />
      )}
    </Page>
  );
}

function Usage({ usage, busy }: { usage: UsageHistory; busy: boolean }) {
  const { t, i18n } = useTranslation();
  const numbers = useNumbers();
  const botName = useBotNames();
  const tokens = (line: UsageLine) =>
    t("company.usage.tokens", {
      input: numbers.count(line.tokens.input),
      output: numbers.count(line.tokens.output),
      calls: numbers.count(line.calls),
    });
  const used = usage.total.calls > 0 || usage.total.tokens.input + usage.total.tokens.output > 0;
  const services = new Map(usage.byService.map((each) => [each.service, each.name]));

  return (
    <div data-usage={usage.days} aria-busy={busy || undefined} className="space-y-8">
      <ListGroup>
        <li id="usage-total" className="flex flex-col gap-0.5 px-4 py-3">
          <span className="text-footnote text-ink-2">{t("company.usage.total")}</span>
          <span className="text-title tabular-nums">{numbers.cost(usage.total.cost)}</span>
          <span className="text-footnote text-ink-2 tabular-nums">{tokens(usage.total)}</span>
        </li>
        <li className="px-4 pt-1 pb-3">
          <DayBars usage={usage} />
        </li>
      </ListGroup>

      {used ? (
        <>
          <ListGroup title={t("company.usage.byService")}>
            {usage.byService.map((each) => (
              <Row
                key={each.service || "none"}
                id={`usage-service-${each.service || "none"}`}
                title={each.name || t("company.usage.unknownService")}
                subtitle={tokens(each)}
                detail={numbers.cost(each.cost)}
              />
            ))}
          </ListGroup>
          <ListGroup title={t("company.usage.byModel")}>
            {usage.byModel.map((each) => (
              <Row
                key={`${each.service}/${each.model}`}
                title={each.model || t("company.usage.unknownModel")}
                subtitle={[
                  services.get(each.service) || t("company.usage.unknownService"),
                  tokens(each),
                ].join(" · ")}
                detail={numbers.cost(each.cost)}
              />
            ))}
          </ListGroup>
          <ListGroup title={t("company.usage.byBot")}>
            {usage.byBot.map((each) => (
              <Row
                key={each.botId}
                id={`usage-bot-${each.botId}`}
                title={botName(each.botId)}
                subtitle={tokens(each)}
                detail={numbers.cost(each.cost)}
              />
            ))}
            {usage.memory.calls > 0 ? (
              <Row
                id="usage-memory"
                title={t("company.usage.memory")}
                subtitle={tokens(usage.memory)}
                detail={numbers.cost(usage.memory.cost)}
              />
            ) : null}
            {usage.apps.calls > 0 ? (
              <Row
                id="usage-apps"
                title={t("company.usage.apps")}
                subtitle={tokens(usage.apps)}
                detail={numbers.cost(usage.apps.cost)}
              />
            ) : null}
          </ListGroup>
        </>
      ) : (
        <EmptyState id="usage-empty">{t("company.usage.empty")}</EmptyState>
      )}

      <div className="space-y-2 px-4 text-footnote text-pretty text-ink-2">
        <p>{t("company.usage.noteDays")}</p>
        {usage.unpriced ? <p id="usage-unpriced">{t("company.usage.unpriced")}</p> : null}
        {usage.missing.length > 0 ? (
          <p id="usage-missing" role="status">
            {t("company.usage.missing", {
              bots: joinList(usage.missing.map(botName), i18n.language),
            })}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The cost of each day as a bar, the highest full height and the last day, today, in lime, as the
 * budget draws it; the label says the day it peaked.
 */
function DayBars({ usage }: { usage: UsageHistory }) {
  const { t } = useTranslation();
  const serverDays = useServerDaysNote();
  const numbers = useNumbers();
  const peak = usage.byDay.reduce(
    (best, day) => (day.cost > (best?.cost ?? 0) ? day : best),
    usage.byDay[0],
  );
  const top = peak?.cost ?? 0;
  const label =
    peak && top > 0
      ? t("company.usage.chartLabel", {
          count: usage.days,
          day: numbers.day(peak.day),
          cost: numbers.cost(top),
        })
      : t("company.usage.chartEmpty", { count: usage.days });
  const last = usage.byDay.length - 1;
  const days = usage.byDay.map((day, index) => ({
    day: day.day,
    cost: day.cost,
    today: index === last,
    title: `${numbers.day(day.day)} · ${numbers.cost(day.cost)}`,
  }));
  const ticks =
    last > 0
      ? [
          { at: 0, label: numbers.day(usage.byDay[0]?.day ?? "") },
          { at: last, label: numbers.day(usage.byDay[last]?.day ?? "") },
        ]
      : [];

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-footnote text-ink-2 compact:text-subhead">
        {t("company.usage.chart")}
        {serverDays ? ` · ${serverDays}` : null}
      </figcaption>
      <SpendBars
        days={days}
        top={top}
        label={label}
        ticks={ticks}
        className="h-24"
        barsProps={{ "data-usage-chart": true }}
      />
    </figure>
  );
}
