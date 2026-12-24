import { useNamedBots } from "@novogent/core/queries";

import { useBotMachines } from "@/components/roster/machines";

/** Use the same names on cards, filters and assignment choices. */
export const useBoardBots = () => useNamedBots(useBotMachines());
