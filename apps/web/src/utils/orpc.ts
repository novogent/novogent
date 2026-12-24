import type { AppRouterClient } from "@novogent/api/routers/index";
import { LIVE_SOCKET_PATH, LIVE_STREAMS } from "@novogent/api/schemas/live-socket";
import { liveSocketLink, watchSilence } from "@novogent/core";
import { workspaceQueryClient } from "@novogent/core/queries";
import { createORPCClient, DynamicLink } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";

import { SERVER_URL } from "../lib/server-url";

/** A failed query without its own error state is told in a toast (components/query-errors.tsx). */
export const queryClient = workspaceQueryClient();

function rpcLink(keepalive: boolean) {
  return new RPCLink({
    url: `${SERVER_URL}/rpc`,
    // A live stream whose connection died without closing errors after its silence, so it reconnects.
    async fetch(request, options) {
      return watchSilence(await fetch(request, { ...options, credentials: "include", keepalive }));
    },
  });
}

const requests = rpcLink(false);
const liveSocket = liveSocketLink(
  () => new WebSocket(`${SERVER_URL.replace(/^http/, "ws")}${LIVE_SOCKET_PATH}`),
);

/** The streams a page keeps open ride the live socket; every other call is its own request. */
const link = new DynamicLink((_options, path) =>
  LIVE_STREAMS.has(path.join(".")) ? liveSocket : requests,
);

export const client: AppRouterClient = createORPCClient(link);

/**
 * For small reports a page sends as it goes away (closed, reloaded, put behind): the browser
 * finishes them after the page is gone, which an ordinary request does not survive.
 */
export const parting: AppRouterClient = createORPCClient(rpcLink(true));

export const orpc = createTanstackQueryUtils(client);
