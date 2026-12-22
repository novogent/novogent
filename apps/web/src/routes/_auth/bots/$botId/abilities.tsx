import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { AbilitiesScreen } from "@/components/abilities/abilities-screen";
import { BotGate } from "@/components/bot-page/rights";
import { useBotOf } from "@/components/connections/bot-subpage";

/** `?skill=<name>` opens one piece of know-how over the whole list. */
function validateSearch(search: Record<string, unknown>): { skill?: string } {
  const skill = search.skill;
  return {
    skill: typeof skill === "string" && skill.length > 0 && skill.length <= 200 ? skill : undefined,
  };
}

export const Route = createFileRoute("/_auth/bots/$botId/abilities")({
  validateSearch,
  component: AbilitiesRoute,
});

function AbilitiesRoute() {
  const { botId } = Route.useParams();
  const { skill } = Route.useSearch();
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  return (
    <BotGate botId={botId} need="manage" title={t("abilities.title", { name })}>
      <AbilitiesScreen botId={botId} skill={skill} />
    </BotGate>
  );
}
