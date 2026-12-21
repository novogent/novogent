import type { Service } from "@novogent/api/schemas/accounts";
import type { BotSpend } from "@novogent/api/schemas/budget";
import { planSummary } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import { modelHomeOf } from "@/components/settings/model-home";
import { PlanLine } from "@/components/settings/plan-line";
import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

/**
 * The connected service by its id when it reports a plan `PlanLine` can draw: the allowance that
 * measures the use a plan includes, which Hermes bills at nothing and no dollar budget counts.
 */
export function usePlanOf(spend: BotSpend | undefined): (serviceId: string) => Service | null {
  const { roster } = useShell();
  const bot = spend?.unpriced.length
    ? roster.rows.find((row) => row.id === spend.botId)?.bot
    : undefined;
  const home = bot ? modelHomeOf(bot) : "primary";
  const available = !!bot && (!bot.machine || bot.machine.state === "online");
  const accounts = useQuery({
    ...orpc.accounts.overview.queryOptions({ input: { home } }),
    enabled: available,
    staleTime: 60_000,
    meta: { ownErrorState: true },
  });
  return (serviceId) => {
    if (!available) return null;
    const service = accounts.data?.services.find((each) => each.id === serviceId);
    return service && (service.restingUntil || planSummary(service.plan, new Date()))
      ? service
      : null;
  };
}

/**
 * What measures a Bot's use that no budget counts: "ChatGPT plan" and what is left of it, or, with
 * no plan reported, that its model runs at no price this budget can stop.
 */
export function UnpricedUse({ spend }: { spend: BotSpend }) {
  const { t } = useTranslation();
  const planOf = usePlanOf(spend);
  const service = spend.unpriced.map((each) => planOf(each.service)).find((each) => each !== null);
  if (!service) return <>{t("company.budget.unpriced")}</>;
  return (
    <span className="flex min-w-0 items-center gap-1.5" data-plan={service.id}>
      <span className="shrink-0">{t("company.budget.onPlan", { service: service.name })}</span>
      <PlanLine plan={service.plan} restingUntil={service.restingUntil} />
    </span>
  );
}
