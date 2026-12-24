import { useNamesOfBots } from "@novogent/core/queries";
import { useContext } from "react";

import { ShellContext } from "@/components/shell/shell-context";

/**
 * Each Bot's name and machine by company ID. An unknown ID reads as itself.
 * Inside the app frame the live roster, kept on the device, names the Bots until the list loads.
 */
export function useBotNames(): (id: string | null) => string {
  return useNamesOfBots(useContext(ShellContext)?.roster.rows);
}
