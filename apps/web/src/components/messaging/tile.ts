import type { Bot } from "@novogent/api/schemas/bots";
import { messagingTileNote } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import type { BotTileView } from "@/components/bot-page/tiles";
import { orpc } from "@/utils/orpc";

/** The Bot page's Messaging tile: "On", "Off", "Waiting" for a Telegram code, "Linking" WhatsApp. */
export function useMessagingTile(bot: Bot): BotTileView {
  const { t } = useTranslation();
  const overview = useQuery({
    ...orpc.messaging.overview.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
  });
  const setups = useQuery({
    ...orpc.messaging.setups.queryOptions({ input: { botId: bot.id, watching: false } }),
    meta: { ownErrorState: true },
  });
  const label = t("messaging.tile.label");
  if (overview.isError || setups.isError) return { label, note: t("messaging.tile.error") };
  if (!overview.data) return { label };
  const note = messagingTileNote(overview.data, setups.data);
  return { label, note: t(note.key), live: note.live };
}
