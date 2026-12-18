import type { Context } from "@novogent/api/context";
import { LIVE_SOCKET_PATH } from "@novogent/api/schemas/live-socket";
import type { RPCHandler } from "@orpc/server/ws";

import { serverContext } from "./context";
import { socketRoute, watchSocket } from "./sockets";

/** The close a socket gets when its person's session ends; the app then signs in again. */
const SIGNED_OUT = 4401;

/**
 * A page's live streams (`LIVE_STREAMS`), all on one socket at `LIVE_SOCKET_PATH`, answered by
 * `handler` for the person who opened it, as `/rpc` answers their requests.
 */
export function liveSocketRoute(handler: RPCHandler<Context>) {
  return socketRoute({
    prefix: LIVE_SOCKET_PATH,
    parse: (rest) => (rest === "" ? true : null),
    serve: (browser, _target, person) => {
      const unwatch = watchSocket(browser, person, {
        signedOut: () => browser.close(SIGNED_OUT, "signed out"),
        gone: () => browser.terminate(),
      });
      browser.on("close", unwatch);
      void handler.upgrade(browser, { context: { ...serverContext, session: person.session } });
    },
  });
}
