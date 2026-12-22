import type { PluginServices } from "@novogent/api/company/channel";
import { startCompanion } from "@novogent/api/company/start";
import type { IncomingMessage } from "node:http";
import { isIPv6 } from "node:net";
import type { Duplex } from "node:stream";

import { greetingSchema, welcomeMachine, type LinkFrames } from "@novogent/api/company/handshake";
import { RemoteHome } from "@novogent/api/company/remote";
import { WebSocket, WebSocketServer } from "ws";

import { clientAddress, trustedProxies, type TrustedProxies } from "./client-address";

export const PEER_PATH = "/api/hermes/peer";
export const PEER_LIMIT = 1 << 20;
/** How long a connection may take to prove a key, and a proven machine to finish its handshake. */
const PROOF_MS = 5_000;
const HANDSHAKE_MS = 20_000;
/** Connections in a handshake at once: from one address, and in all. */
const PER_SOURCE = 8;
const IN_ALL = 64;

export function readFrame(data: unknown): unknown {
  if (typeof data !== "string" || Buffer.byteLength(data) > PEER_LIMIT) return null;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

/**
 * A link's socket once both ends proved their key, as oRPC's client and handler take one: it seals
 * what goes out, and ends the link at the first frame the other end did not seal.
 */
export class SealedSocket extends EventTarget {
  constructor(
    private readonly socket: WebSocket,
    private readonly frames: LinkFrames,
  ) {
    super();
    socket.on("message", (sealed) => {
      const data = Buffer.isBuffer(sealed) ? frames.open(sealed) : null;
      if (data === null) return socket.terminate();
      this.dispatchEvent(new MessageEvent("message", { data }));
    });
    socket.once("close", () => this.dispatchEvent(new Event("close")));
  }
  get readyState() {
    return this.socket.readyState;
  }
  send(data: string | ArrayBufferLike | ArrayBufferView) {
    const frame = ArrayBuffer.isView(data)
      ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : typeof data === "string"
        ? data
        : new Uint8Array(data);
    this.socket.send(this.frames.seal(frame));
  }
  close() {
    this.socket.terminate();
  }
}

/** The next frame, or null when it is not JSON text or the socket closes first. */
function nextFrame(socket: WebSocket): Promise<unknown> {
  const { promise, resolve } = Promise.withResolvers<unknown>();
  const closed = () => resolve(null);
  socket.once("close", closed);
  socket.once("message", (data, binary) => {
    socket.off("close", closed);
    resolve(binary ? null : readFrame(data.toString()));
  });
  return promise;
}

/** One connection's place among the handshakes, from the upgrade until it is a machine's link. */
interface Place {
  source: string;
  /** Whom it speaks for: the pairing code or machine its greeting named, which this company knows. */
  known?: string;
  proven: boolean;
  timer: NodeJS.Timeout;
}

/**
 * Anyone who reaches the server can open these sockets, so the ones that proved nothing make room
 * for a newcomer instead of holding it out: strangers first, the oldest first.
 */
class Handshakes {
  private readonly places = new Map<WebSocket, Place>();

  /** False when every place is held by a machine that proved its key. */
  enter(socket: WebSocket, source: string) {
    const own = [...this.places].filter(([, place]) => place.source === source);
    if (own.length >= PER_SOURCE && !this.free(own)) return false;
    if (this.places.size >= IN_ALL && !this.free([...this.places])) return false;
    this.places.set(socket, {
      source,
      proven: false,
      timer: setTimeout(() => socket.terminate(), PROOF_MS),
    });
    socket.once("close", () => this.leave(socket));
    return true;
  }

  private free(places: [WebSocket, Place][]) {
    const open = places.filter(([, place]) => !place.proven);
    const [socket] = open.find(([, place]) => place.known === undefined) ?? open[0] ?? [];
    if (!socket) return false;
    this.leave(socket);
    socket.terminate();
    return true;
  }

  /** Naming a machine proves nothing, so one name holds one unproven place: its newest. */
  greeted(socket: WebSocket, name: string) {
    const place = this.places.get(socket);
    if (!place) return;
    for (const [other, { known, proven }] of this.places)
      if (!proven && known === name) {
        this.leave(other);
        other.terminate();
      }
    place.known = name;
  }

  /** A machine has one handshake: its newest replaces one it left behind. */
  proved(socket: WebSocket) {
    const place = this.places.get(socket);
    if (!place) return;
    for (const [other, { known, proven }] of this.places)
      if (proven && known === place.known) other.terminate();
    place.proven = true;
    clearTimeout(place.timer);
    place.timer = setTimeout(() => socket.terminate(), HANDSHAKE_MS);
  }

  leave(socket: WebSocket) {
    clearTimeout(this.places.get(socket)?.timer);
    this.places.delete(socket);
  }
}

async function link(socket: WebSocket, plugins: PluginServices, handshakes: Handshakes) {
  const auth = plugins.server.installations?.enrollment;
  if (!auth) return socket.terminate();
  const greeting = greetingSchema.safeParse(await nextFrame(socket)).data;
  if (!greeting) return socket.terminate();
  const key = await auth.keyFor(greeting);
  if (!key) return socket.terminate();
  handshakes.greeted(socket, greeting.pairing ?? greeting.installation);
  const company = await auth.companyId();
  if (socket.readyState !== WebSocket.OPEN) return;
  const { welcome, admit } = welcomeMachine(company, greeting, key);
  const answer = nextFrame(socket);
  socket.send(JSON.stringify(welcome));
  const machine = admit(await answer);
  if (!machine || socket.readyState !== WebSocket.OPEN) return socket.terminate();
  handshakes.proved(socket);
  const { session, entry, frames } = machine;
  const home = RemoteHome.connected(session, new SealedSocket(socket, frames));
  const id = await auth.accept(home, entry);
  await home.confirm(AbortSignal.timeout(5000), false);
  if (home.signal.aborted) return;
  handshakes.leave(socket);
  if (entry.pairing === undefined) {
    await startCompanion(plugins, id, home);
    if (!home.signal.aborted) await home.confirm(AbortSignal.timeout(5000), true);
  }
  if (home.signal.aborted) return;
  let alive = true;
  socket.on("pong", () => {
    alive = true;
  });
  const timer = setInterval(() => {
    if (!alive) return socket.terminate();
    alive = false;
    socket.ping();
  }, 25_000);
  socket.once("close", () => clearInterval(timer));
}

function allowed(request: IncomingMessage, origins: ReadonlySet<string>) {
  const headers = request.headers;
  if (
    request.url !== PEER_PATH ||
    headers.origin !== undefined ||
    headers.cookie !== undefined ||
    headers.authorization !== undefined ||
    headers["sec-websocket-protocol"] !== undefined
  )
    return false;
  const host = headers.host;
  if (!host) return false;
  const address = request.socket.remoteAddress;
  const loopback = address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
  if (!loopback) return false;
  if (headers["x-forwarded-proto"] === "https") return origins.has("https://" + host);
  return (
    /^127\.0\.0\.1:[0-9]+$/.test(host) &&
    !headers["x-forwarded-for"] &&
    !headers["x-forwarded-proto"] &&
    !headers.forwarded
  );
}

/** One visitor holds every address of an IPv6 /64, so those count as one source. */
function networkOf(address: string) {
  const [plain = ""] = address.split("%");
  if (!isIPv6(plain)) return address;
  // The URL parser writes every spelling of an address the same way.
  const [head, tail] = new URL(`http://[${plain}]`).hostname.slice(1, -1).split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const zeros = Array.from({ length: 8 - start.length - end.length }, () => "0");
  return [...start, ...zeros, ...end].slice(0, 4).join(":");
}

function sourceOf({ headers, socket }: IncomingMessage, proxies: TrustedProxies) {
  const forwarded = headers["x-forwarded-for"];
  const hops = new Headers(forwarded ? { "x-forwarded-for": String(forwarded) } : {});
  return networkOf(clientAddress(hops, socket.remoteAddress, proxies));
}

/** Only an existing HTTPS proxy on this host or a direct loopback companion can enter here. */
export function peerUpgrade(
  plugins: PluginServices,
  origins: ReadonlySet<string>,
  proxies = trustedProxies(),
) {
  const server = new WebSocketServer({
    noServer: true,
    clientTracking: false,
    maxPayload: PEER_LIMIT,
    perMessageDeflate: false,
  });
  const handshakes = new Handshakes();
  return (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (!allowed(request, origins)) {
      socket.destroy();
      return;
    }
    server.handleUpgrade(request, socket, head, (client) => {
      client.on("error", () => client.terminate());
      if (!handshakes.enter(client, sourceOf(request, proxies))) return client.terminate();
      void link(client, plugins, handshakes).catch(() => client.terminate());
    });
  };
}
