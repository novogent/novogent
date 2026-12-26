import { ORPCError } from "@orpc/client";
import { onlineManager, QueryCache, QueryClient } from "@tanstack/react-query";

const online = () => onlineManager.isOnline();

/** An answer the server meant (no right to it, not there, a wrong input): asking again changes nothing. */
export const isRefusal = (error: unknown): boolean =>
  error instanceof ORPCError &&
  error.status >= 400 &&
  error.status < 500 &&
  error.status !== 408 &&
  error.status !== 429;

/**
 * The query client of an open workspace. By default the library holds every request while the device
 * says it is offline: a page with nothing to show loads without end, a press does nothing until the
 * network is back and then happens unasked, and a server on this computer, which needs no network,
 * is never reached. Here a request always goes out and fails in words, and what a page already
 * shows stays until the network is back.
 *
 * What was read once also outlives a read that fails later. The library calls such a query failed
 * and a page would put an error over its content and drop a form half filled in; here it stays read,
 * out of date, and `useQueryFailures` says so. A refusal still fails it: the person may no longer
 * see it, or it is gone.
 */
export const workspaceQueryClient = () =>
  new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.state.data === undefined || isRefusal(error)) return;
        query.setState({ status: "success", error: null });
      },
    }),
    defaultOptions: {
      queries: {
        networkMode: "always",
        refetchOnMount: online,
        refetchOnWindowFocus: online,
        refetchOnReconnect: true,
        // Asking again without a network only delays saying so.
        retry: (failures, error) => online() && !isRefusal(error) && failures < 3,
      },
      mutations: { networkMode: "always" },
    },
  });
