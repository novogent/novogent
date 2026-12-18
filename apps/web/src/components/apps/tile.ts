import type { Bot } from "@novogent/api/schemas/bots";
import { appsTileNote } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import type { BotTileView } from "@/components/bot-page/tiles";
import { orpc } from "@/utils/orpc";

/** The Bot page's Apps tile: "3 on", "Off" or "Connecting", with a light while any app is on. */
export function useAppsTile(bot: Bot): BotTileView {
  const { t } = useTranslation();
  const summary = useQuery({
    ...orpc.apps.summary.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
  });
  const label = t("apps.tile.label");
  if (summary.isError) return { label, note: t("apps.tile.error") };
  if (!summary.data) return { label };
  const note = appsTileNote(summary.data);
  return note.key === "apps.tile.on"
    ? { label, note: t(note.key, { count: note.count }), live: true }
    : { label, note: t(note.key) };
}
