import { randomUUID } from "node:crypto";

import type { DiscoveredHome } from "@novogent/hermes";
import { HERMES_MIN_VERSION } from "@novogent/hermes/install";
import { compareVersions } from "@novogent/installer";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/websocket";

import type { BusyInput } from "../schemas/bots";
import { BindingError, type BoundProfile } from "./bindings";
import {
  PEER_CONCURRENCY,
  PEER_TIMEOUT_MS,
  peerEvent,
  peerSessionSchema,
  sameSession,
  sameTarget,
  type PeerClient,
  type PeerRequest,
  type PeerResult,
  type PeerSession,
} from "./peer";

const destination = ({ profile, proof }: BoundProfile) => ({ name: profile.name, proof });

/** A socket is already authenticated at this boundary. Closing it invalidates every pending reply. */
export class RemoteHome {
  private readonly lifetime = new AbortController();
  private busyInput = false;
  private active = 0;
  readonly session: PeerSession;

  static connected(
    session: PeerSession,
    socket: Pick<
      WebSocket,
      "addEventListener" | "removeEventListener" | "send" | "readyState" | "close"
    >,
  ): RemoteHome {
    const client: PeerClient = createORPCClient(new RPCLink({ websocket: socket }));
    const home = new RemoteHome(session, client, () => socket.close());
    socket.addEventListener("close", () => home.close(), { once: true });
    return home;
  }

  constructor(
    session: PeerSession,
    private readonly client: PeerClient,
    private readonly shutdown: () => void,
  ) {
    const accepted = peerSessionSchema.safeParse(session);
    if (!accepted.success || compareVersions(accepted.data.hermes, HERMES_MIN_VERSION) < 0)
      throw new BindingError("incompatible");
    this.session = Object.freeze(accepted.data);
  }

  get signal(): AbortSignal {
    return this.lifetime.signal;
  }

  close() {
    if (this.signal.aborted) return;
    this.lifetime.abort(new BindingError("unreachable"));
    this.shutdown();
  }

  private async request(
    command: PeerRequest,
    operation: string,
    caller?: AbortSignal,
  ): Promise<PeerResult> {
    // oRPC sends an abort frame for a cancelled call. Closing the transport already ends all
    // calls, and trying to send that frame after a disconnect rejects outside the caller.
    const wire = AbortSignal.any([
      AbortSignal.timeout(PEER_TIMEOUT_MS),
      ...(caller ? [caller] : []),
    ]);
    const signal = AbortSignal.any([this.signal, wire]);
    if (signal.aborted || this.active >= PEER_CONCURRENCY) throw new BindingError("unreachable");
    this.active++;
    const cancelled = Promise.withResolvers<never>();
    const stop = () => cancelled.reject(new BindingError("unreachable"));
    signal.addEventListener("abort", stop, { once: true });
    try {
      return await Promise.race([this.receive(command, operation, wire), cancelled.promise]);
    } catch (error) {
      if (error instanceof BindingError) throw error;
      throw new BindingError("unreachable");
    } finally {
      signal.removeEventListener("abort", stop);
      this.active--;
    }
  }

  private async receive(
    command: PeerRequest,
    operation: string,
    signal: AbortSignal,
  ): Promise<PeerResult> {
    const events = await this.client.run(
      { stamp: { ...this.session, operation }, command },
      { signal },
    );
    let final: PeerResult | undefined;
    let started = false;
    for await (const raw of events) {
      this.signal.throwIfAborted();
      signal.throwIfAborted();
      const parsed = peerEvent.safeParse(raw);
      if (!parsed.success || final) throw new BindingError("mismatch");
      const { stamp, result } = parsed.data;
      if (!sameSession(this.session, stamp) || stamp.operation !== operation)
        throw new BindingError("mismatch");
      if (command.kind === "confirm") {
        if (result.kind !== "confirm") throw new BindingError("mismatch");
      } else if (command.kind === "probe") {
        if (result.kind !== "probe" || result.identity !== this.session.installation)
          throw new BindingError("mismatch");
      } else if (command.kind === "roster") {
        if (result.kind !== "roster" || result.roster.identity !== this.session.installation)
          throw new BindingError("mismatch");
      } else {
        if (
          result.kind === "confirm" ||
          result.kind === "probe" ||
          result.kind === "roster" ||
          !sameTarget(command.target, result.target)
        )
          throw new BindingError("mismatch");
        if (result.kind === "before" && command.kind === "set" && !started) {
          started = true;
          continue;
        }
        if (
          result.kind !== command.kind ||
          (result.kind === "set" && command.kind === "set" && result.mode !== command.mode) ||
          (result.kind === "receipt" &&
            command.kind === "receipt" &&
            result.write !== command.write)
        )
          throw new BindingError("mismatch");
      }
      final = result;
    }
    signal.throwIfAborted();
    if (!final || this.signal.aborted) throw new BindingError("unreachable");
    return final;
  }

  async confirm(signal: AbortSignal) {
    const reply = await this.request({ kind: "confirm" }, randomUUID(), signal);
    if (reply.kind !== "confirm") throw new BindingError("mismatch");
  }

  async probe(signal: AbortSignal) {
    const reply = await this.request({ kind: "probe" }, randomUUID(), signal);
    if (reply.kind !== "probe") throw new BindingError("mismatch");
    return reply.capabilities;
  }

  async discover(expectedNames: readonly string[] = []): Promise<DiscoveredHome> {
    const reply = await this.request(
      { kind: "roster", expected: [...expectedNames] },
      randomUUID(),
    );
    if (reply.kind !== "roster") throw new BindingError("mismatch");
    this.busyInput = reply.capabilities.includes("busyInput");
    return reply.roster;
  }

  async readBusyInput(bot: BoundProfile, signal?: AbortSignal) {
    if (!this.busyInput) throw new BindingError("unsupported");
    const result = await this.request(
      { kind: "read", target: destination(bot) },
      randomUUID(),
      signal,
    );
    if (result.kind !== "read") throw new BindingError("mismatch");
    return result.mode;
  }

  async setBusyInput(bot: BoundProfile, mode: BusyInput, operation: string, signal?: AbortSignal) {
    if (!this.busyInput) throw new BindingError("unsupported");
    const result = await this.request(
      { kind: "set", target: destination(bot), mode },
      operation,
      signal,
    );
    if (result.kind !== "set") throw new BindingError("mismatch");
  }

  async receipt(bot: BoundProfile, write: string, signal?: AbortSignal) {
    const result = await this.request(
      { kind: "receipt", target: destination(bot), write },
      randomUUID(),
      signal,
    );
    if (result.kind !== "receipt") throw new BindingError("mismatch");
    return result.mode;
  }
}
