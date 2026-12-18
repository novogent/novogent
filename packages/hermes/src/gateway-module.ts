import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { tsImport } from "tsx/esm/api";

import { GATEWAY_CLIENT_PATH } from "./install";

/** One raw notification from the gateway: `{type, session_id?, payload?}`. */
export interface RawGatewayEvent {
  type: string;
  session_id?: string;
  payload?: unknown;
}

/** A question the gateway asks the client (approval, clarify, secret, …). */
export interface RawServerRequest {
  id: string;
  method: string;
  params: Record<string, unknown>;
  respond: (result: Record<string, unknown>) => void;
  fail: (code: number, message: string) => void;
}

/** What `hermes gateway attach --json` grants: the owner's socket and a single-use ticket. */
export interface GatewayGrant {
  url: string;
  protocols: string[];
  profile_id: string;
  instance_id: string;
}

/** The part of Hermes' `GatewayClientOptions` Novogent uses. */
export interface GatewayClientOptions {
  connect: (start: boolean, recover: boolean) => Promise<GatewayGrant>;
  terminalConnectFailure?: (error: Error) => string | undefined;
  requestTimeoutMs?: number;
  onLifecycle?: (line: string) => void;
  source?: string;
  client?: { name: string; version?: string };
}

/** The part of Hermes' `GatewayClient` Novogent uses. Checked structurally at load time. */
export interface GatewayClient {
  readonly attached: boolean;
  start(): void;
  drain(): void;
  kill(reason?: string): void;
  request<T = unknown>(
    method: string,
    params?: Record<string, unknown>,
    timeoutMs?: number,
  ): Promise<T>;
  on(event: "event", listener: (event: RawGatewayEvent) => void): unknown;
  on(event: "request", listener: (request: RawServerRequest) => void): unknown;
  on(event: "exit", listener: (info: unknown) => void): unknown;
  off(event: string, listener: (...args: never[]) => void): unknown;
}

export type GatewayClientConstructor = new (options: GatewayClientOptions) => GatewayClient;

const loaded = new Map<string, Promise<GatewayClientConstructor>>();

/**
 * Loads Hermes' own Node gateway client from the installed Hermes, so the protocol always matches the
 * Hermes version Novogent talks to. The module is TypeScript source; tsx compiles it on load.
 */
export function loadGatewayClient(agentDir: string): Promise<GatewayClientConstructor> {
  let pending = loaded.get(agentDir);
  if (!pending) {
    pending = (async () => {
      const url = pathToFileURL(join(agentDir, GATEWAY_CLIENT_PATH)).href;
      const mod = (await tsImport(url, import.meta.url)) as { GatewayClient?: unknown };
      const ctor = mod.GatewayClient;
      if (typeof ctor !== "function" || typeof ctor.prototype?.request !== "function") {
        throw new Error(`${url} does not export a GatewayClient class`);
      }
      return ctor as GatewayClientConstructor;
    })();
    loaded.set(agentDir, pending);
    pending.catch(() => loaded.delete(agentDir));
  }
  return pending;
}
