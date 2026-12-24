import type { Bot } from "@novogent/api/schemas/bots";
import { useMessagingNote } from "@novogent/core/queries";

import type { BotTileView } from "@/components/bot-page/tiles";

/** The Bot page's Messaging tile: "On", "Off", "Waiting" for a Telegram code, "Linking" WhatsApp. */
export const useMessagingTile = (bot: Bot): BotTileView => useMessagingNote(bot.id);
