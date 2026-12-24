import { useQuery } from "@tanstack/react-query";

import type { AccessRequestsState } from "../messaging/index.ts";
import type { RosterState } from "../react/use-roster.ts";
import { useApi } from "./api.ts";
import { useHubBoard } from "./hub-board.ts";

/**
 * What waits for the person, as For you lists it: the company decisions waiting for a person, each
 * Bot asking in its chat, each card a Bot blocked on a person on the board, and each person asking
 * to message a Bot. `count` is what is still theirs to do, the number the For you tab carries; a
 * request just allowed stays as its receipt. Until `loading` is over and while `boardUnread` holds,
 * an empty list does not mean that nothing waits.
 */
export function useWaiting({
  roster,
  access,
}: {
  roster: RosterState;
  access: AccessRequestsState;
}) {
  const { orpc } = useApi();
  const decisions = useQuery({
    ...orpc.company.waiting.queryOptions(),
    meta: { ownErrorState: true },
  });
  const board = useHubBoard();
  const pending = decisions.data?.decisions ?? [];
  const blocked = board.data?.blocked ?? [];
  const open = access.requests.filter((request) => !request.allowed).length;
  return {
    decisions,
    loading: decisions.isPending || board.isPending || roster.status === "loading",
    boardUnread: board.data ? !board.data.boardRead : board.isError,
    pending,
    blocked,
    waiting: roster.waiting,
    requests: access.requests,
    count: pending.length + roster.waiting.length + blocked.length + open,
  };
}
