import type { Page } from "@playwright/test";

/** The app's live socket (`LIVE_SOCKET_PATH` in packages/api), which carries its open streams. */
const LIVE_SOCKET = /\/rpc\/socket$/;

/** oRPC's messages on a socket: a call has no type, then a response, a stream event, an abort. */
const EVENT = 3;
const ABORT = 4;

interface Message {
  i: number;
  t?: number;
  p?: { u?: string };
}

const isCallOf = (message: Message, path: string): boolean =>
  message.t === undefined && message.p?.u === `/${path.replaceAll(".", "/")}`;

/** What the page's calls of a stream meet: the server, no answer, or a socket that closes. */
export type LiveStreamCourse = "pass" | "hold" | "refuse";

/**
 * Steers the page's calls of the stream `path` (dotted, such as `live.watch`) on its live socket:
 * `hold` leaves them unanswered, as on a slow connection; `refuse` closes the socket as the call
 * arrives, as a server that cannot reach Hermes drops it; `pass` lets them through. Returns the
 * setter for the course of the calls still to come. Call it before the page opens.
 */
export async function steerLiveStream(
  page: Page,
  path: string,
  course: LiveStreamCourse,
): Promise<(next: LiveStreamCourse) => void> {
  let current = course;
  await page.routeWebSocket(LIVE_SOCKET, (socket) => {
    const server = socket.connectToServer();
    const held = new Set<number>();
    socket.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as Message;
      if (isCallOf(message, path) && current === "refuse") {
        void socket.close();
        void server.close();
        return;
      }
      if (isCallOf(message, path) && current === "hold") {
        held.add(message.i);
        return;
      }
      if (message.t === ABORT && held.has(message.i)) return;
      server.send(raw);
    });
  });
  return (next) => {
    current = next;
  };
}

/**
 * Answers the page's calls of the stream `path` (dotted, such as `live.watch`) on its live socket
 * with `events()` and keeps them open; every other message passes between the page and the
 * stack's server. Call it before the page opens.
 */
export async function scriptLiveStream(
  page: Page,
  path: string,
  events: () => readonly unknown[],
): Promise<void> {
  await page.routeWebSocket(LIVE_SOCKET, (socket) => {
    const server = socket.connectToServer();
    const scripted = new Set<number>();
    socket.onMessage((raw) => {
      const message = JSON.parse(String(raw)) as Message;
      if (isCallOf(message, path)) {
        scripted.add(message.i);
        socket.send(
          JSON.stringify({ i: message.i, p: { h: { "content-type": "text/event-stream" } } }),
        );
        for (const json of events())
          socket.send(JSON.stringify({ i: message.i, t: EVENT, p: { e: "message", d: { json } } }));
        return;
      }
      if (message.t === ABORT && scripted.has(message.i)) return;
      server.send(raw);
    });
  });
}
