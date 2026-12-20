import type { Bot } from "@novogent/api/schemas/bots";
import { connectionsTileNote } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import type { BotTileView } from "@/components/bot-page/tiles";
import { orpc } from "@/utils/orpc";

/** The Bot page's Connections tile: "3 on", "Off" or "Connecting", lit while any is on. */
export function useConnectionsTile(bot: Bot): BotTileView {
  const { t } = useTranslation();
  const summary = useQuery({
    ...orpc.connections.summary.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
  });
  const label = t("connections.tile.label");
  if (summary.isError) return { label, note: t("connections.tile.error") };
  if (!summary.data) return { label };
  const note = connectionsTileNote(summary.data);
  return note.key === "connections.tile.on"
    ? { label, note: t(note.key, { count: note.count }), live: true }
    : { label, note: t(note.key) };
}
