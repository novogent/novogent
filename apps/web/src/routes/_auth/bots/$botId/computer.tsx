import { useTranslation } from "@novogent/i18n";
import { createFileRoute } from "@tanstack/react-router";

import { BotGate } from "@/components/bot-page/rights";
import { ComputerPage } from "@/components/computer/computer-page";

type Search = { watch?: true };

export const Route = createFileRoute("/_auth/bots/$botId/computer")({
  // `?watch=true` opens the live view at once (the chat's computer card links here).
  validateSearch: (search: Record<string, unknown>): Search => ({
    watch: search.watch === true || search.watch === "true" ? true : undefined,
  }),
  component: ComputerScreen,
});

function ComputerScreen() {
  const { botId } = Route.useParams();
  const { watch } = Route.useSearch();
  const { t } = useTranslation();
  return (
    <BotGate botId={botId} need="message" title={t("computer.title")}>
      <ComputerPage botId={botId} watch={watch === true} />
    </BotGate>
  );
}
