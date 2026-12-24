import type { Bot } from "@novogent/api/schemas/bots";
import { useConnectionsNote } from "@novogent/core/queries";

import type { BotTileView } from "@/components/bot-page/tiles";

/** The Bot page's Connections tile: "3 on", "Off" or "Connecting", lit while any is on. */
export const useConnectionsTile = (bot: Bot): BotTileView => useConnectionsNote(bot.id);
