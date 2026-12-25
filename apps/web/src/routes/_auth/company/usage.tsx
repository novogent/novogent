import { USAGE_WINDOWS, type UsageHistory, type UsageWindow } from "@novogent/api/schemas/budget";
import {
  useUsage,
  useUsageDays,
  useUsageTotal,
  useUsageWords,
  type UsageRow,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Segmented } from "@novogent/ui/components/segmented";
import { createFileRoute } from "@tanstack/react-router";

import { SpendBars } from "@/components/company/budget";
import { UsageByWork } from "@/components/company/work-cost";
import { WorthALook } from "@/components/company/worth";
import { Page } from "@/components/page";
import { ListGroup, Row } from "@/components/settings/list";
import { PlanLimits } from "@/components/settings/plan-limits";
import { EmptyState, ListSkeleton, LoadError } from "@/components/states";
import { useBotNames } from "@/lib/use-bot-names";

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
 * the cost per day, and the cost and tokens per kind of work, costliest piece of work, model
 * service, model and Bot.
 */
function UsageScreen() {
  const { t } = useTranslation();
  const { days = 30 } = Route.useSearch();
  const navigate = Route.useNavigate();
  const usage = useUsage(days);

  return (
    <Page
      title={t("company.usage.title")}
      intro={t("company.usage.intro")}
      back={{ to: "/company/budget" }}
      together
    >
      <WorthALook />
      {/* What is left now, which the period below does not change. */}
      <PlanLimits />
      <Segmented<`${UsageWindow}`>
        legend={t("company.usage.period")}
        value={`${days}`}
        onChange={(next) =>
          void navigate({
            search: next === "30" ? {} : { days: next === "7" ? 7 : 90 },
            replace: true,
          })
        }
        surface="ground"
        options={USAGE_WINDOWS.map((window) => ({
          value: `${window}` as const,
          label: t("company.usage.days", { count: window }),
          name: t("company.usage.days", { count: window }),
        }))}
      />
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
  const { t } = useTranslation();
  const words = useUsageWords(usage, useBotNames());
  const total = useUsageTotal(usage);
  const rows = (list: readonly UsageRow[], id?: string) =>
    list.map(({ key, title, subtitle, detail }) => (
      <Row
        key={key}
        id={id ? `${id}-${key}` : undefined}
        title={title}
        subtitle={subtitle}
        detail={detail}
      />
    ));

  return (
    <div data-usage={usage.days} aria-busy={busy || undefined} className="space-y-8">
      <ListGroup>
        <li id="usage-total" className="flex flex-col gap-0.5 px-4 py-3">
          <span className="text-footnote text-ink-2">{t("company.usage.total")}</span>
          <span className="text-title tabular-nums">{total}</span>
          <span className="text-footnote text-ink-2 tabular-nums">{words.total.tokens}</span>
        </li>
        <li className="px-4 pt-1 pb-3">
          <DayBars usage={usage} />
        </li>
      </ListGroup>

      {words.used ? (
        <>
          <UsageByWork days={usage.days} />
          <ListGroup title={t("company.usage.byService")}>
            {rows(words.services, "usage-service")}
          </ListGroup>
          <ListGroup title={t("company.usage.byModel")}>{rows(words.models)}</ListGroup>
          <ListGroup title={t("company.usage.byBot")}>
            {rows(words.bots, "usage-bot")}
            {rows(words.others, "usage")}
          </ListGroup>
        </>
      ) : (
        <EmptyState id="usage-empty">{t("company.usage.empty")}</EmptyState>
      )}

      <div className="space-y-2 px-1 text-footnote text-pretty text-ink-2">
        <p>{t("company.usage.noteDays")}</p>
        {usage.unpriced ? <p id="usage-unpriced">{t("company.usage.unpriced")}</p> : null}
        {words.missing ? (
          <p id="usage-missing" role="status">
            {words.missing}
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
  const { caption, days, top, label, ticks } = useUsageDays(usage);

  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-footnote text-ink-2 compact:text-subhead">{caption}</figcaption>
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
