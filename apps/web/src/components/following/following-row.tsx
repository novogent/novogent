import { useTranslation } from "@novogent/i18n";
import { Eye } from "lucide-react";

import { LinkRow, Tile } from "@/components/settings/list";

/** The row on a Bot's page that opens what it looks after between chats. */
export function FollowingRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  return (
    <LinkRow
      id="bot-following"
      to="/bots/$botId/following"
      params={{ botId }}
      icon={
        <Tile>
          <Eye />
        </Tile>
      }
      title={t("following.open", { name })}
      detail={t("following.openNote")}
    />
  );
}
