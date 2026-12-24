import type { Service } from "@novogent/api/schemas/accounts";
import type { BotSpend } from "@novogent/api/schemas/budget";
import { usePlanOfBot } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";

import { PlanLine } from "@/components/settings/plan-line";
import { useShell } from "@/components/shell/shell-context";

/** The connected service by its id when it reports a plan `PlanLine` can draw, for a Bot of the roster. */
export function usePlanOf(spend: BotSpend | undefined): (serviceId: string) => Service | null {
  const { roster } = useShell();
  return usePlanOfBot(spend, roster.rows.find((row) => row.id === spend?.botId)?.bot);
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
