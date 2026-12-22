import type { Context } from "@novogent/api/context";
import { LIVE_SOCKET_PATH } from "@novogent/api/schemas/live-socket";
import type { RPCHandler } from "@orpc/server/ws";

import { socketRoute, watchSocket } from "./sockets";

/** The close a socket gets when its person's session ends; the app then signs in again. */
const SIGNED_OUT = 4401;

/** Unsent bytes a page's live socket may hold; past it the page is not reading. */
export const LIVE_BACKLOG = 16 << 20;

type Sender = Parameters<RPCHandler<Context>["upgrade"]>[0];

/**
 * `socket` for the RPC handler, which writes every event without waiting for it to be read. One
 * that falls too far behind is cut off, and its page connects again and reads the current state.
 */
export function boundedSender(
  socket: Sender & { bufferedAmount: number; terminate: () => void },
): Sender {
  return {
    addEventListener: socket.addEventListener.bind(socket),
    send: (data: Parameters<Sender["send"]>[0]) => {
      if (socket.bufferedAmount > LIVE_BACKLOG) return socket.terminate();
      socket.send(data);
    },
  };
}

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
      void handler.upgrade(boundedSender(browser), {
        context: { ...person.server, session: person.session },
      });
    },
  });
}
