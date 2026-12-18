import type { Bot } from "@novogent/api/schemas/bots";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import type { BotTileView } from "@/components/bot-page/tiles";
import { orpc } from "@/utils/orpc";

/** The Bot page's memory tile: "7 things", "Empty", or no note while the count is unknown. */
export function useMemoryTile(bot: Bot): BotTileView {
  const { t } = useTranslation();
  const list = useQuery({
    ...orpc.memory.list.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
  });
  const count = list.data?.entries.length;
  return {
    label: t("memory.tile"),
    note:
      count === undefined
        ? undefined
        : count === 0
          ? t("memory.tileEmpty")
          : t("memory.tileCount", { count }),
  };
}
