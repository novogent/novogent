import type { Bot } from "@novogent/api/schemas/bots";
import { useAbilitiesNote } from "@novogent/core/queries";

import type { BotTileView } from "@/components/bot-page/tiles";

/** The Bot page's Abilities tile. */
export const useAbilitiesTile = (bot: Bot): BotTileView => useAbilitiesNote(bot.id);
