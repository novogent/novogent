import type { Bot } from "@novogent/api/schemas/bots";
import { useRoutinesNote } from "@novogent/core/queries";

import type { BotTileView } from "@/components/bot-page/tiles";

/** The Bot page's routines tile. */
export const useRoutinesTile = (bot: Bot): BotTileView => useRoutinesNote(bot.id);
