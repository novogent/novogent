import { companionRelay } from "./plugin-routes";
import { once } from "node:events";

import { greetCompany } from "@novogent/api/company/handshake";
import { PeerHost, peerRouter } from "@novogent/api/company/peer";
import type { HermesHub } from "@novogent/hermes";
import {
  companionOrigin,
  type CompanionConfig,
  type ReplacementProof,
} from "@novogent/installer/companion-config";
import { RPCHandler } from "@orpc/server/websocket";
import { WebSocket } from "ws";

import { PEER_LIMIT, PEER_PATH, readFrame, SealedSocket } from "./peer-socket";
import { failureText } from "./request-gate";

function endpoint(origin: string) {
  const url = new URL(PEER_PATH, companionOrigin.parse(origin));
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url;
}

/**
 * One outbound channel, which serves nothing before the company proved the key of this machine or
 * of its pairing code. A TLS redirect must never take the handshake to a different address.
 */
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
    const { version: hermes } = hub.install;
    if (!hermes) throw new Error("Hermes has no version");
    const { greeting, enter } = greetCompany(config.company, identity, config.credential, grant);
    await once(socket, "open", { signal: deadline });
    const answer = once(socket, "message", { signal: deadline });
    socket.send(JSON.stringify(greeting));
    const [data, binary] = await answer;
    const entered = enter(!binary && Buffer.isBuffer(data) ? readFrame(data.toString()) : null, {
      hermes,
      address: config.address,
      replacement,
    });
    if (!entered) throw new Error("Unrecognized company");
    const { session, entry, frames } = entered;
    const ready = Promise.withResolvers<void>();
    const admitted = Promise.withResolvers<boolean>();
    lifetime.signal.addEventListener("abort", () => admitted.resolve(false), { once: true });
    const host = new PeerHost(hub, session, {
      pairing: !!grant,
      confirm: (active) => (active ? admitted.resolve(true) : ready.resolve()),
    });
    const handler = new RPCHandler(peerRouter);
    const failed = (kind: string, error: unknown) =>
      console.error(`company: ${kind} failed here: ${failureText(error)}`);
    const context = { host, session, lifetime: lifetime.signal, relay, failed };
    const sealed = new SealedSocket(socket, frames);
    sealed.addEventListener("message", (event) => {
      if (!(event instanceof MessageEvent)) return;
      // The company already has a failed call's error. `upgrade` would let it end this process.
      handler.message(sealed, event.data, { context }).catch((error: unknown) => {
        console.error(failureText(error));
      });
    });
    sealed.addEventListener("close", () => handler.close(sealed));
    deadline.throwIfAborted();
    socket.send(JSON.stringify(entry));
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
