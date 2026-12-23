import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { History } from "lucide-react";

import { BotGate } from "@/components/bot-page/rights";
import { AdvancedSettings } from "@/components/bot-page/settings/advanced";
import { KNOWN_KEYS } from "@/components/bot-page/settings/known";
import { PlainSettings } from "@/components/bot-page/settings/plain";
import { BotSubpage, useBotOf } from "@/components/connections/bot-subpage";
import { LinkRow, ListGroup, Tile } from "@/components/settings/list";
import { Loaded } from "@/components/states";
import { orpc } from "@/utils/orpc";

export const Route = createFileRoute("/_auth/bots/$botId/settings")({ component: SettingsRoute });

function SettingsRoute() {
  const { botId } = Route.useParams();
  const { t } = useTranslation();
  const { name } = useBotOf(botId);
  const title = t("botSettings.title", { name });
  return (
    <BotGate botId={botId} need="owner" title={title}>
      <BotSettings key={botId} botId={botId} title={title} />
    </BotGate>
  );
}

/** How one Bot works, as Hermes's own settings of it: the few a person would change, then the rest. */
function BotSettings({ botId, title }: { botId: string; title: string }) {
  const { t } = useTranslation();
  const list = useQuery({
    ...orpc.hermesSettings.list.queryOptions({ input: { botId, keys: KNOWN_KEYS } }),
    meta: { ownErrorState: true },
  });
  return (
    <BotSubpage botId={botId} title={title} intro={t("botSettings.intro")}>
      <Loaded query={list} failed={t("botSettings.loadError")} rows={6}>
        {(data) => (
          <>
            <PlainSettings botId={botId} settings={data.settings} />
            <ListGroup>
              <LinkRow
                to="/settings/changes"
                icon={
                  <Tile>
                    <History />
                  </Tile>
                }
                title={t("botSettings.changes")}
              />
            </ListGroup>
            <AdvancedSettings botId={botId} />
          </>
        )}
      </Loaded>
    </BotSubpage>
  );
}
