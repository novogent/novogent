import { useQuery } from "@tanstack/react-query";

import { orpc } from "@/utils/orpc";

/** The company's memory service: whether it is on, and which Bot keeps it. */
export function useMemoryService() {
  return useQuery({
    ...orpc.memory.service.queryOptions(),
    staleTime: 60_000,
    meta: { ownErrorState: true },
  });
}
