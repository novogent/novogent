import { useComputer as useSharedComputer } from "@novogent/core/queries";

import { useSentFrom } from "@/lib/sent-from";

import { PAGE_VIEWER } from "./screen-stream";

/** One Bot's computer as this page sees it, with every action on it. */
export const useComputer = (botId: string, name: string) =>
  useSharedComputer(botId, name, { viewer: PAGE_VIEWER, sentFrom: useSentFrom() });
