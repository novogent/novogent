import { useBoardTicks } from "@novogent/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { useBotMachines } from "@/components/roster/machines";
import { client, orpc } from "@/utils/orpc";

/** Use the same names on cards, filters and assignment choices. */
export function useBoardBots() {
  const query = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  const machines = useBotMachines();
  const bots = (query.data ?? []).map((bot) => {
    const machine = machines.get(bot.id);
    return machine ? { ...bot, name: machine.botName } : bot;
  });
  return { bots, isError: query.isError, refetch: query.refetch };
}

// Its own module so the card page follows the board without loading the board screen and its
// drag library.

/**
 * Reads the board, every open card and what the blocked cards wait for again whenever the server
 * says a card changed.
 */
export function useBoardLive(): void {
  const queryClient = useQueryClient();
  const onChange = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: orpc.board.key() });
    void queryClient.invalidateQueries({ queryKey: orpc.hub.board.key() });
  }, [queryClient]);
  useBoardTicks({ client, onChange });
}
