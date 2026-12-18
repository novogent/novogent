import { useQuery } from "@tanstack/react-query";
import { useContext, useMemo } from "react";

import { ShellContext } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

/**
 * Each Bot's name by its profile name, for lines that name a Bot; an unknown id reads as itself.
 * Inside the app frame the live roster, kept on the device, names the Bots until the list loads.
 */
export function useBotNames(): (id: string | null) => string {
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const rows = useContext(ShellContext)?.roster.rows;
  return useMemo(() => {
    const names = new Map((rows ?? []).map((row) => [row.bot.id, row.bot.name]));
    for (const bot of bots.data ?? []) names.set(bot.id, bot.name);
    return (id: string | null) => (id ? (names.get(id) ?? id) : "");
  }, [rows, bots.data]);
}
