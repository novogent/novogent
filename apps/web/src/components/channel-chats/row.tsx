import { useHasChannelChats } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { MessagesSquare } from "lucide-react";

import { LinkRow, Tile } from "@/components/settings/list";

/** The row on a Bot's page that opens what people write to it in messaging apps, once some did. */
export function ChannelChatsRow({ botId }: { botId: string }) {
  const { t } = useTranslation();
  if (!useHasChannelChats(botId)) return null;
  return (
    <LinkRow
      id="bot-conversations"
      to="/bots/$botId/conversations"
      params={{ botId }}
      icon={
        <Tile>
          <MessagesSquare />
        </Tile>
      }
      title={t("messaging.chats.title")}
    />
  );
}
