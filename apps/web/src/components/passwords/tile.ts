import type { Bot } from "@novogent/api/schemas/bots";
import { usePasswordsNote } from "@novogent/core/queries";

import type { BotTileView } from "@/components/bot-page/tiles";

/** The Bot page's Passwords tile: how many logins, cards and addresses the Bot has. */
export const usePasswordsTile = (bot: Bot): BotTileView => usePasswordsNote(bot.id);
