import { useTranslation } from "@novogent/i18n";
import { Video } from "lucide-react";

import { useBotRights } from "@/components/bot-page/rights";
import { LinkRow, Tile } from "@/components/settings/list";

/** The row on a Bot's page that opens its notes of calls, for whoever may give it work. */
export function MeetingsRow({ botId }: { botId: string }) {
  const { t } = useTranslation();
  const { may } = useBotRights(botId);
  if (!may("assign")) return null;
  return (
    <LinkRow
      id="bot-meetings"
      to="/bots/$botId/meetings"
      params={{ botId }}
      icon={
        <Tile>
          <Video />
        </Tile>
      }
      title={t("meetings.title")}
    />
  );
}
