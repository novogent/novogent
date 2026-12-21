import { companionRelay } from "./plugin-routes";
import { once } from "node:events";

import { PeerHost, peerRouter, peerSessionSchema } from "@novogent/api/company/peer";
import type { HermesHub } from "@novogent/hermes";
import {
  companionOrigin,
  type CompanionConfig,
  type ReplacementProof,
} from "@novogent/installer/companion-config";
import { RPCHandler } from "@orpc/server/ws";
import { WebSocket } from "ws";

import { challengeSchema, destinationFor, PEER_LIMIT, PEER_PATH, readFrame } from "./peer-socket";

function endpoint(origin: string) {
  const url = new URL(PEER_PATH, companionOrigin.parse(origin));
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url;
}

/** One outbound channel. A TLS redirect must never take a grant to a different address. */
export async function connectCompanion(
  config: CompanionConfig,
  hub: HermesHub,
  identity: string,
  signal: AbortSignal,
  grant?: string,
  replacement?: ReplacementProof,
) {
  signal.throwIfAborted();
  if (replacement && !grant) throw new Error("Recovery requires a new pairing code");
  const socket = new WebSocket(endpoint(config.origin), {
    followRedirects: false,
    rejectUnauthorized: true,
    perMessageDeflate: false,
    maxPayload: PEER_LIMIT,
    handshakeTimeout: 10_000,
  });
  const lifetime = new AbortController();
  const relay = grant ? undefined : companionRelay(hub, identity);
  const stop = () => socket.terminate();
  socket.on("error", stop);
  signal.addEventListener("abort", stop, { once: true });
  const disconnected = new Promise<void>((done) =>
    socket.once("close", () => {
      lifetime.abort();
      signal.removeEventListener("abort", stop);
      done();
    }),
  );
  const closed = disconnected.then(() => relay?.closed());
  const deadline = AbortSignal.any([signal, lifetime.signal, AbortSignal.timeout(20_000)]);
  try {
    const [data, binary] = await once(socket, "message", { signal: deadline });
    const challenge = challengeSchema.safeParse(
      !binary && Buffer.isBuffer(data) ? readFrame(data.toString()) : null,
    );
    if (
      !challenge.success ||
      challenge.data.destination !== destinationFor(config.company, challenge.data.connection)
    )
      throw new Error("Unrecognized company");
    const { version, connection } = challenge.data;
    const session = peerSessionSchema.parse({
      version,
      connection,
      company: config.company,
      installation: identity,
      hermes: hub.install.version,
    });
    const ready = Promise.withResolvers<void>();
    const admitted = Promise.withResolvers<boolean>();
    lifetime.signal.addEventListener("abort", () => admitted.resolve(false), { once: true });
    const host = new PeerHost(hub, session, {
      pairing: !!grant,
      confirm: (active) => (active ? admitted.resolve(true) : ready.resolve()),
    });
    const handler = new RPCHandler(peerRouter);
    await handler.upgrade(socket, { context: { host, session, lifetime: lifetime.signal, relay } });
    deadline.throwIfAborted();
    socket.send(
      JSON.stringify({
        session,
        proof: { address: config.address, credential: config.credential, grant, replacement },
      }),
    );
    const cancel = () => ready.reject(new Error("Pairing interrupted"));
    deadline.addEventListener("abort", cancel, { once: true });
    try {
      await ready.promise;
    } finally {
      deadline.removeEventListener("abort", cancel);
    }
    return {
      closed,
      admitted: admitted.promise,
      signal: lifetime.signal,
      close: () => socket.close(),
    };
  } catch {
    stop();
    throw new Error("Could not verify the company connection");
  }
}
