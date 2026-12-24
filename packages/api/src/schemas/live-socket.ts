/**
 * Where a web client opens its one socket for the streams it keeps open while a page shows them.
 * Over HTTP/1.1 a browser keeps six connections to a server across all of its tabs, and each open
 * stream would hold one; a socket is outside that count and carries every stream of a tab.
 */
export const LIVE_SOCKET_PATH = "/rpc/socket";

/**
 * The origin the phone app names on its requests and sockets. No page can claim it: a browser
 * writes the origin itself, and none has this one.
 */
export const APP_ORIGIN = "novogent://";

/**
 * The procedures a client calls on its live socket, by dotted path. A stream a page keeps open
 * belongs here: one left off holds an HTTP connection for its life, and with six held every other
 * request waits in the browser. Anything else an open app follows is an event of `live.watch`.
 */
export const LIVE_STREAMS: ReadonlySet<string> = new Set([
  "live.watch",
  "bots.events",
  "groups.events",
]);
