import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { ActionsScreen } from "@/components/actions/actions-screen";
import { BotGate } from "@/components/bot-page/rights";
import { useBotOf } from "@/components/connections/bot-subpage";

export const Route = createFileRoute("/_auth/bots/$botId/actions")({
  component: ActionsRoute,
});

function ActionsRoute() {
  const { botId } = Route.useParams();
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  return (
    <BotGate botId={botId} need="manage" title={t("actions.title", { name })}>
      <ActionsScreen botId={botId} />
    </BotGate>
  );
}
