import type { Bot } from "@novogent/api/schemas/bots";
import { countUsed } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useQuery } from "@tanstack/react-query";

import type { BotTileView } from "@/components/bot-page/tiles";
import { orpc } from "@/utils/orpc";

/** The Bot page's abilities tile: "12 on", "None yet", or no note while the count is unknown. */
export function useAbilitiesTile(bot: Bot): BotTileView {
  const { t } = useTranslation();
  const skills = useQuery({
    ...orpc.abilities.skills.queryOptions({ input: { botId: bot.id } }),
    meta: { ownErrorState: true },
  });
  const list = skills.data;
  return {
    label: t("abilities.tile"),
    note:
      list === undefined
        ? undefined
        : list.length === 0
          ? t("abilities.tileNone")
          : t("abilities.tileOn", { count: countUsed(list) }),
  };
}
