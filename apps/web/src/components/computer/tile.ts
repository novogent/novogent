import type { Bot } from "@novogent/api/schemas/bots";
import { computerTileNote } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import type { BotTileView } from "@/components/bot-page/tiles";
import { orpc } from "@/utils/orpc";

import { PAGE_VIEWER } from "./screen-stream";

/** The Bot page's Computer tile: "Off", "Setting up", "On" or "In use by you", lit while it is on. */
export function useComputerTile(bot: Bot): BotTileView {
  const { t } = useTranslation();
  const status = useQuery({
    ...orpc.computer.status.queryOptions({ input: { botId: bot.id, viewer: PAGE_VIEWER } }),
    meta: { ownErrorState: true },
  });
  const label = t("computer.tile.label");
  if (status.isError) return { label, note: t("computer.tile.error") };
  if (!status.data) return { label };
  const note = computerTileNote(status.data);
  return { label, note: t(note.key), live: note.live };
}
