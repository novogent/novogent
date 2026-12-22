import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { BotGate } from "@/components/bot-page/rights";
import { MemoryScreen } from "@/components/memory/memory-screen";

export const Route = createFileRoute("/_auth/bots/$botId/memory")({
  component: MemoryRoute,
});

function MemoryRoute() {
  const { botId } = Route.useParams();
  const { t } = useTranslation();
  return (
    <BotGate botId={botId} need="owner" title={t("memory.tile")}>
      <MemoryScreen botId={botId} />
    </BotGate>
  );
}
