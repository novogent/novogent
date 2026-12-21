import { useQuery } from "@tanstack/react-query";
import { useContext, useMemo } from "react";

import { useMachineLabels } from "@/components/roster/machines";
import { ShellContext } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

/**
 * Each Bot's name and machine by company ID. An unknown ID reads as itself.
 * Inside the app frame the live roster, kept on the device, names the Bots until the list loads.
 */
export function useBotNames(): (id: string | null) => string {
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const rows = useContext(ShellContext)?.roster.rows;
  const known = useMemo(() => {
    const byId = new Map((rows ?? []).map(({ bot }) => [bot.id, bot]));
    for (const bot of bots.data ?? []) byId.set(bot.id, bot);
    return [...byId.values()];
  }, [rows, bots.data]);
  const machines = useMachineLabels(known);
  return useMemo(() => {
    const names = new Map(known.map((bot) => [bot.id, machines.get(bot.id)?.botName ?? bot.name]));
    return (id: string | null) => (id ? (names.get(id) ?? id) : "");
  }, [known, machines]);
}
