import { BOT_ACTION_DAYS } from "@novogent/api/schemas/actions";
import { useTranslation } from "@novogent/i18n";
import { History } from "lucide-react";

import { LinkRow, ListGroup, Tile } from "@/components/settings/list";

/** The row on a Bot's page that opens what it did. */
export function ActionsRow({ botId, name }: { botId: string; name: string }) {
  const { t } = useTranslation();
  return (
    <ListGroup>
      <LinkRow
        to="/bots/$botId/actions"
        params={{ botId }}
        icon={
          <Tile>
            <History />
          </Tile>
        }
        title={t("actions.open", { name })}
        detail={t("actions.openNote", { count: BOT_ACTION_DAYS })}
      />
    </ListGroup>
  );
}
