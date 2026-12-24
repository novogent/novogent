import { useQuery } from "@tanstack/react-query";

import { useApi } from "./api.ts";

// The Hub (ADR-024) reads and never stores: Hermes's board is read again every 15 s, wherever what
// waits for the person is counted.
const BOARD_REFRESH_MS = 15_000;

/** The cards waiting on a person and the cards Bots work on now, from Hermes's board. */
export function useHubBoard() {
  const { orpc } = useApi();
  return useQuery({
    ...orpc.hub.board.queryOptions(),
    refetchInterval: BOARD_REFRESH_MS,
    meta: { ownErrorState: true },
  });
}
