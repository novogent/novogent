import type { Bot } from "@novogent/api/schemas/bots";
import { useComputerTile as useTile } from "@novogent/core/queries";

import { PAGE_VIEWER } from "./screen-stream";

/** The Bot page's Computer tile: "Off", "Setting up", "On" or "In use by you", lit while it is on. */
export const useComputerTile = (bot: Bot) => useTile(bot.id, PAGE_VIEWER);
