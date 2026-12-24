import type { Bot } from "@novogent/api/schemas/bots";
import { useAbilitiesNote } from "@novogent/core/queries";

import type { BotTileView } from "@/components/bot-page/tiles";

/** The Bot page's abilities tile: "12 on", "None yet", or no note while the count is unknown. */
export const useAbilitiesTile = (bot: Bot): BotTileView => useAbilitiesNote(bot.id);
