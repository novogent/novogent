import type { PluginServices } from "@novogent/api/company/channel";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";

import { APP_ORIGIN } from "@novogent/api/schemas/live-socket";
import type { SignIn } from "@novogent/auth";
import { WebSocketServer, type WebSocket } from "ws";

import type { TrustedProxies } from "./client-address";
import { PEER_PATH, peerUpgrade } from "./peer-socket";

// The sockets a browser opens on the server, each under its own path: the gate every one of them
// passes (a path the server serves, a page of a trusted origin, a signed-in person) is here once.

/** From the browser: an RFB client's small messages (a paste is at most 256 KiB), a call's audio. */
const BROWSER_MAX_PAYLOAD = 1 << 20;
const SESSION_CHECK_MS = 30_000;
const PING_MS = 25_000;

type SignInSession = NonNullable<Awaited<ReturnType<SignIn["getSession"]>>>;

/** The person a socket was opened by, the headers that signed them in and their session. */
export interface SocketPerson {
  userId: string;
  headers: Headers;
  session: SignInSession;
  signIn: SignIn;
  server: PluginServices["server"];
}

export interface SocketRoute<Target> {
  /** The path's start, such as `/screen/`. */
  prefix: string;
  requireOrigin?: boolean;
  /** The target the rest of the address names, or null for a bad request. */
  parse: (rest: string, query: URLSearchParams) => Target | null;
  serve: (browser: WebSocket, target: Target, person: SocketPerson) => void;
}

/** A route as the gate holds it: its target is read before the person is known. */
export interface MountedRoute {
  prefix: string;
  requireOrigin?: boolean;
  open: (
    rest: string,
    query: URLSearchParams,
  ) => ((browser: WebSocket, person: SocketPerson) => void) | null;
}

export function socketRoute<Target>(route: SocketRoute<Target>): MountedRoute {
  return {
    prefix: route.prefix,
    requireOrigin: route.requireOrigin === true,
    open: (rest, query) => {
      const target = route.parse(rest, query);
      return target === null ? null : (browser, person) => route.serve(browser, target, person);
    },
  };
}

function headersOf(request: IncomingMessage): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (Array.isArray(value)) for (const one of value) headers.append(name, one);
    else if (value !== undefined) headers.set(name, value);
  }
  return headers;
}

/** Answers an upgrade with a status and ends its connection, whatever the other end does. */
export function refuse(socket: Duplex, status: number, text: string) {
  socket.end(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`, () =>
    socket.destroy(),
  );
}

/** Rechecks the same workspace session for the entire life of a socket. */
export function socketUpgrade(
  routes: MountedRoute[],
  plugins: PluginServices,
  signIn: SignIn,
  url: string,
  proxies: TrustedProxies,
) {
  const origins = new Set([...plugins.server.trustedOrigins, APP_ORIGIN]);
  const acceptPeer = peerUpgrade(
    plugins,
    new Set([...plugins.server.trustedOrigins, url]),
    proxies,
  );
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: BROWSER_MAX_PAYLOAD,
    perMessageDeflate: false,
  });

  return (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (request.url === PEER_PATH) return acceptPeer(request, socket, head);
    const url = URL.parse(request.url ?? "/", "http://socket.invalid");
    if (!url) return refuse(socket, 400, "Bad Request");
    const route = routes.find((each) => url.pathname.startsWith(each.prefix));
    if (!route) return refuse(socket, 404, "Not Found");
    let serve: ReturnType<MountedRoute["open"]> = null;
    try {
      serve = route.open(
        decodeURIComponent(url.pathname.slice(route.prefix.length)),
        url.searchParams,
      );
    } catch {
      // A malformed escape in the address.
    }
    if (!serve) return refuse(socket, 400, "Bad Request");
    const opened = serve;
    // A browser sends its page's origin with every socket; a page of another site never gets one.
    const origin = request.headers.origin;
    if (origin === undefined ? route.requireOrigin : !origins.has(origin))
      return refuse(socket, 403, "Forbidden");
    const headers = headersOf(request);
    void signIn
      .getSession(headers)
      .then(
        (session) => {
          if (!session?.user) return refuse(socket, 401, "Unauthorized");
          const userId = session.user.id;
          sockets.handleUpgrade(request, socket, head, (browser) => {
            // `ws` reports a malformed or oversized frame as an error, which unheard ends the server.
            browser.on("error", () => browser.terminate());
            opened(browser, { userId, headers, session, signIn, server: plugins.server });
          });
        },
        () => refuse(socket, 503, "Service Unavailable"),
      )
      .catch(() => socket.destroy());
  };
}

/**
 * Ends a socket when its person signs out or their session expires (`signedOut`), and when the
 * browser stops answering pings (`gone`): a tunnel or proxy drops a socket that stays quiet.
 * Returns the stop for both watches.
 */
export function watchSocket(
  browser: WebSocket,
  person: SocketPerson,
  ends: { signedOut: () => void; gone: () => void; checked?: () => void },
): () => void {
  const session = setInterval(() => {
    void person.signIn.getSession(person.headers).then((found) => {
      if (
        found?.user.id !== person.userId ||
        found.session.id !== person.session.session.id ||
        found.session.expiresAt.getTime() <= Date.now()
      )
        ends.signedOut();
      else ends.checked?.();
    }, ends.gone);
  }, SESSION_CHECK_MS);
  let alive = true;
  browser.on("pong", () => {
    alive = true;
  });
  const ping = setInterval(() => {
    if (!alive) return ends.gone();
    alive = false;
    browser.ping();
  }, PING_MS);
  return () => {
    clearInterval(session);
    clearInterval(ping);
  };
}
