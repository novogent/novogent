import { useQuery } from "@tanstack/react-query";

import { useShell } from "@/components/shell/shell-context";
import { orpc } from "@/utils/orpc";

/**
 * What waits for the person, as For you lists it: the company decisions waiting for a person, each
 * Bot asking in its chat, and each person asking to message a Bot. `count` is what is still
 * theirs to do, the number the For you tab carries; a request just allowed stays as its receipt.
 */
export function useForYou() {
  const { roster, access } = useShell();
  const decisions = useQuery({
    ...orpc.company.decisions.queryOptions({ input: { status: "pending", limit: 100 } }),
    meta: { ownErrorState: true },
  });
  const pending = decisions.data?.decisions ?? [];
  const open = access.requests.filter((request) => !request.allowed).length;
  return {
    decisions,
    pending,
    waiting: roster.waiting,
    requests: access.requests,
    count: pending.length + roster.waiting.length + open,
  };
}
