import type { QueryClient, QueryKey } from "@tanstack/react-query";

/**
 * Writes a change into a cached read before the server confirms it and returns the value it
 * replaced. A read of the key already on its way is dropped first: its answer predates the change
 * and would otherwise land after it and put the old value back.
 */
export async function changeCached<T>(
  queryClient: QueryClient,
  queryKey: QueryKey,
  change: (data: T) => T,
): Promise<T | undefined> {
  await queryClient.cancelQueries({ queryKey });
  const before = queryClient.getQueryData<T>(queryKey);
  queryClient.setQueryData<T>(queryKey, (data) => (data === undefined ? data : change(data)));
  return before;
}
