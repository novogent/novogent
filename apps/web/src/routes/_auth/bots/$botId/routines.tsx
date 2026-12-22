import { useTranslation } from "@novogent/i18n";
import { Outlet, createFileRoute } from "@tanstack/react-router";

import { BotGate } from "@/components/bot-page/rights";

/** A Bot's routines (`routines/index.tsx`) and one routine with its runs (`routines/$routineId.tsx`). */
export const Route = createFileRoute("/_auth/bots/$botId/routines")({
  component: BotRoutinesLayout,
});

function BotRoutinesLayout() {
  const { botId } = Route.useParams();
  const { t } = useTranslation();
  return (
    <BotGate botId={botId} need="assign" title={t("routines.title")}>
      <Outlet />
    </BotGate>
  );
}
