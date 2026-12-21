import type { PluginServices } from "@novogent/api/company/channel";
import { startCompanion } from "@novogent/api/company/start";
import { createHash, randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";

import { machineProof } from "@novogent/api/company/enrollment";
import { PEER_CONCURRENCY, peerSessionSchema } from "@novogent/api/company/peer";
import { RemoteHome } from "@novogent/api/company/remote";
import { NOVOGENT_VERSION } from "@novogent/api/version";
import { WebSocket, WebSocketServer } from "ws";
import { z } from "zod";

export const PEER_PATH = "/api/hermes/peer";
export const PEER_LIMIT = 1 << 20;
export const challengeSchema = z.strictObject({
  version: z.literal(NOVOGENT_VERSION),
  connection: z.uuid(),
  destination: z.string().regex(/^[a-f0-9]{64}$/),
});
const helloSchema = z.strictObject({
  proof: machineProof,
  session: peerSessionSchema,
});

// The company ID in the owner's code stays private until the client recognizes the TLS endpoint.
export const destinationFor = (company: string, connection: string) =>
  createHash("sha256")
    .update(company + "." + connection)
    .digest("hex");

export function readFrame(data: unknown): unknown {
  if (typeof data !== "string" || Buffer.byteLength(data) > PEER_LIMIT) return null;
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

/** oRPC's client takes a DOM socket. On the company side the peer opened a Node socket to us. */
class ClientSocket extends EventTarget {
  constructor(private readonly socket: WebSocket) {
    super();
    socket.on("message", (data, binary) => {
      this.dispatchEvent(new MessageEvent("message", { data: binary ? data : data.toString() }));
    });
    socket.once("close", () => this.dispatchEvent(new Event("close")));
  }
  get readyState() {
    return this.socket.readyState;
  }
  send(data: Parameters<WebSocket["send"]>[0]) {
    this.socket.send(data);
  }
  close() {
    this.socket.terminate();
  }
}

async function link(socket: WebSocket, plugins: PluginServices, stopHandshake: () => void) {
  const auth = plugins.server.installations?.enrollment;
  if (!auth) return socket.terminate();
  const company = await auth.companyId();
  if (socket.readyState !== WebSocket.OPEN) return;
  const connection = randomUUID();
  const challenge = {
    version: NOVOGENT_VERSION,
    connection,
    destination: destinationFor(company, connection),
  };
  const first = Promise.withResolvers<unknown>();
  const cancel = () => first.resolve(null);
  socket.once("close", cancel);
  socket.once("message", (data, binary) =>
    first.resolve(binary ? null : readFrame(data.toString())),
  );
  socket.send(JSON.stringify(challenge));
  const parsed = helloSchema.safeParse(await first.promise);
  socket.off("close", cancel);
  if (!parsed.success || socket.readyState !== WebSocket.OPEN) return socket.terminate();
  const { session, proof } = parsed.data;
  if (session.company !== company || session.connection !== connection) return socket.terminate();
  const home = RemoteHome.connected(session, new ClientSocket(socket));
  const id = await auth.accept(home, proof);
  await home.confirm(AbortSignal.timeout(5000), false);
  if (home.signal.aborted) return;
  stopHandshake();
  if (!proof.grant) {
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

/** Only an existing HTTPS proxy on this host or a direct loopback companion can enter here. */
export function peerUpgrade(plugins: PluginServices, origins: ReadonlySet<string>) {
  const server = new WebSocketServer({
    noServer: true,
    clientTracking: false,
    maxPayload: PEER_LIMIT,
    perMessageDeflate: false,
  });
  let pending = 0;
  return (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (!allowed(request, origins) || pending >= PEER_CONCURRENCY) {
      socket.destroy();
      return;
    }
    server.handleUpgrade(request, socket, head, (client) => {
      pending++;
      const timeout = setTimeout(() => client.terminate(), 20_000);
      const finish = () => {
        clearTimeout(timeout);
        pending--;
        client.off("close", finish);
      };
      client.once("close", finish);
      client.on("error", () => client.terminate());
      void link(client, plugins, finish).catch(() => client.terminate());
    });
  };
}
