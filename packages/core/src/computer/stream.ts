import { LIVE_CLOSE } from "@novogent/api/schemas/computer";

import { LIVE_START, liveAfterClose, retryAfter, type LiveState } from "./live.ts";
import { RfbClient, type RfbDraw, type RfbOptions } from "./rfb.ts";

/** The path of a Bot's screen on the server; `viewer` is the app's key for its live views. */
export const screenPath = (botId: string, viewer: string): string =>
  `/screen/${encodeURIComponent(botId)}?viewer=${encodeURIComponent(viewer)}`;

export interface ScreenStream {
  /** The current session, for pointer, keys and pasting; null while not connected. */
  readonly session: RfbClient | null;
  stop(): void;
}

/**
 * Keeps a live view of a Bot's screen until stopped: connects, hands over what to draw, and after a
 * drop connects again while the computer is on, after the pause the live model gives. `onState`
 * hears every change, `onSize` the screen's size in pixels.
 */
export function openScreenStream(options: {
  /** Opens a socket at `screenPath`. */
  socket: () => WebSocket;
  onState: (state: LiveState) => void;
  onSize: (size: { width: number; height: number }) => void;
  draw: (op: RfbDraw) => void | Promise<void>;
  updated?: () => void | Promise<void>;
  /** Asked for each connection, whose zlib streams start over. */
  rfb: () => RfbOptions;
}): ScreenStream {
  const { onState, onSize, draw, updated, rfb } = options;
  let state: LiveState = LIVE_START;
  let socket: WebSocket | null = null;
  let session: RfbClient | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const set = (next: LiveState) => {
    state = next;
    onState(next);
  };

  const connect = () => {
    if (stopped) return;
    let open: WebSocket;
    try {
      open = options.socket();
    } catch {
      // No address to reach the server at now, as while the phone is offline.
      retry(LIVE_CLOSE.dropped);
      return;
    }
    open.binaryType = "arraybuffer";
    socket = open;
    const client = new RfbClient(
      {
        send: (bytes) => {
          if (open.readyState === WebSocket.OPEN) open.send(bytes);
        },
        ready: (screen) => {
          onSize(screen);
          set({ phase: "live" });
        },
        resize: onSize,
        draw,
        ...(updated ? { updated } : {}),
        // Not a clean close: that would hand the computer back while this app may still hold it.
        failed: () => {
          if (open.readyState === WebSocket.OPEN) open.close(LIVE_CLOSE.dropped);
        },
      },
      rfb(),
    );
    session = client;
    open.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) client.receive(new Uint8Array(event.data));
    };
    open.onclose = (event) => {
      client.close();
      // A socket this view already replaced says nothing about the current one.
      if (socket !== open || stopped) return;
      socket = null;
      session = null;
      retry(event.code);
    };
  };

  const retry = (code: number) => {
    const next = liveAfterClose(state, code);
    set(next);
    const wait = retryAfter(next);
    if (wait !== null) timer = setTimeout(connect, wait);
  };

  set(LIVE_START);
  connect();

  return {
    get session() {
      return state.phase === "live" ? session : null;
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
      session?.close();
      // A clean close: Hermes hands the computer back if this view still held it.
      socket?.close(1000);
      socket = null;
      session = null;
    },
  };
}

/** Presses and lets go of one key. */
export function pressKey(session: RfbClient | null | undefined, keysym: number): void {
  session?.key(keysym, true);
  session?.key(keysym, false);
}

/** Moves to a place and clicks there with `button`. */
export function clickAt(
  session: RfbClient | null | undefined,
  at: { x: number; y: number },
  button: number,
): void {
  session?.pointer(at.x, at.y, 0);
  session?.pointer(at.x, at.y, button);
  session?.pointer(at.x, at.y, 0);
}
