import type { ClientContext, ClientLink } from "@orpc/client";
import { RPCLink } from "@orpc/client/websocket";

import { LIVE_SILENCE_MS } from "./live.ts";

/** How long the socket may stay quiet before it asks the server whether it is still there. */
const BEAT_MS = 5_000;

interface Socket {
  socket: WebSocket;
  link: RPCLink<ClientContext>;
}

/**
 * A link that sends every call on one WebSocket at `url`, opened on the first call and again after
 * the last one closed. A socket that died without closing (a sleeping laptop, a network that changed
 * underneath) never closes on its own, so a quiet socket sends `healthCheck`, and one that hears
 * nothing for `LIVE_SILENCE_MS` ends: its calls fail and each stream's `keepLive` connects again.
 */
export function liveSocketLink<T extends ClientContext>(url: string): ClientLink<T> {
  let current: Socket | null = null;

  const open = (): Socket => {
    const socket = new WebSocket(url);
    const link = new RPCLink<ClientContext>({ websocket: socket });
    const entry: Socket = { socket, link };
    let heard = Date.now();
    let beat: ReturnType<typeof setInterval> | undefined;
    const end = () => {
      clearInterval(beat);
      if (current === entry) current = null;
    };
    socket.addEventListener("message", () => {
      heard = Date.now();
    });
    socket.addEventListener("close", end);
    socket.addEventListener("open", () => {
      heard = Date.now();
      beat = setInterval(() => {
        const quiet = Date.now() - heard;
        if (quiet > LIVE_SILENCE_MS) {
          end();
          socket.close();
          // The close of a dead connection waits for a handshake that never comes; the link's own
          // listener hears this one and fails the socket's calls now.
          socket.dispatchEvent(new Event("close"));
        } else if (quiet >= BEAT_MS) {
          void link.call(["healthCheck"], undefined, { context: {} }).catch(() => undefined);
        }
      }, BEAT_MS);
    });
    return entry;
  };

  return {
    call(path, input, options) {
      if (!current || current.socket.readyState > WebSocket.OPEN) current = open();
      return current.link.call(path, input, options);
    },
  };
}
