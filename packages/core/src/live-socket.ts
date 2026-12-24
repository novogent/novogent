import type { ClientContext, ClientLink } from "@orpc/client";
import { RPCLink } from "@orpc/client/websocket";

import { LIVE_SILENCE_MS } from "./live.ts";

/** How long the socket may stay quiet before it asks the server whether it is still there. */
const BEAT_MS = 5_000;

interface Socket {
  socket: WebSocket;
  link: RPCLink<ClientContext>;
}

export interface LiveSocketLink<T extends ClientContext> extends ClientLink<T> {
  /** Closes the socket; the next call opens another. */
  close(): void;
}

/**
 * A link that sends every call on one WebSocket, which `connect` opens on the first call and again
 * after the last one closed. A socket that died without closing (a sleeping laptop, a network that changed
 * underneath) never closes on its own, so a quiet socket sends `healthCheck`, and one that hears
 * nothing for `LIVE_SILENCE_MS` ends: its calls fail and each stream's `keepLive` connects again.
 */
export function liveSocketLink<T extends ClientContext>(
  connect: () => WebSocket,
): LiveSocketLink<T> {
  let current: Socket | null = null;

  /** Ends a socket whose other side may be gone: its calls fail now, not after a closing handshake. */
  const drop = ({ socket }: Socket) => {
    socket.close();
    socket.dispatchEvent(new Event("close"));
  };

  const open = (): Socket => {
    const socket = connect();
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
          drop(entry);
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
    close() {
      if (current) drop(current);
    },
  };
}
