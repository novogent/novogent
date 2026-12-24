import { type ChildProcess, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";

import WebSocket from "ws";
import type { z } from "zod";

import { forgetHost, recordHost, stopOrphanedHosts } from "./api-hosts";
import { hermesProcessEnv, type HermesInstall } from "./install";
import { assertProfileName } from "./profile-name";

export interface HermesApiOptions {
  install: HermesInstall;
  log?: (line: string) => void;
  /** Port for the API host; 0 (the default) lets the OS pick one. */
  port?: number;
  /** How long a start may take before it counts as failed. */
  startTimeoutMs?: number;
  /** How long a stop waits for the host to end on SIGTERM before it kills the host. */
  stopTimeoutMs?: number;
  /** The company's working folder, the only one Hermes's file routes may reach. */
  filesRoot?: string;
}

export interface HermesApiRequest<T> {
  /** Scopes the call to one Bot's Hermes profile (`?profile=`). */
  profile?: string;
  query?: Record<string, string | number | boolean | undefined>;
  /** JSON body; sent as `application/json`. */
  body?: unknown;
  schema: z.ZodType<T>;
  timeoutMs?: number;
}

// Hermes's write guards answer 409 with `format_managed_message` ("Cannot <action>: this Hermes
// installation is managed by <system>. ...") or the `.env` administrator lock ("Cannot <action>
// <key>: it is managed by your administrator (...)"), both in hermes_cli/config.py. Hermes's other
// 409s (a setup not ready yet, a run in flight) never start this way.
const MANAGED_REFUSAL =
  /^Cannot [^\n]+?: (?:this Hermes installation is managed by|it is managed by your administrator) /;

const reasonOf = (detail: unknown): string => {
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && "detail" in detail) {
    return typeof detail.detail === "string" ? detail.detail : "";
  }
  return "";
};

/** A refused or failed call to the Hermes API, with Hermes's own reason when it gave one. */
export class HermesApiError extends Error {
  override name = "HermesApiError";
  constructor(
    message: string,
    readonly status: number,
    readonly detail?: unknown,
  ) {
    super(message);
  }

  /** Hermes's own words for the refusal, "" when it gave none. */
  get reason(): string {
    return reasonOf(this.detail);
  }

  /**
   * Hermes refused a write because a package manager manages its installation or an administrator
   * pinned the setting. Nothing was written, and asking again gets the same answer.
   */
  get managed(): boolean {
    return this.status === 409 && MANAGED_REFUSAL.test(this.reason);
  }
}

/** The API host's own list of the routes it serves, the one path outside `/api/`. */
export const ROUTE_LIST_PATH = "/openapi.json";

const READY = /HERMES_BACKEND_READY port=(\d+)/;
const DEFAULT_TIMEOUT_MS = 30_000;
const NOVOGENT_PLUGIN_ROUTES = "/api/plugins/novogent/";
const STOP_TIMEOUT_MS = 10_000;

/**
 * The company Hermes's HTTP API (sessions, routines, connections, audio, models, messaging), served
 * by a `hermes serve` process this server starts on 127.0.0.1 and owns. Each process gets a session
 * token of its own, so only this server can call it, and whatever later takes the port of one that
 * ended is handed a token that opens nothing; nothing of it reaches a client.
 */
export class HermesApi {
  private readonly options: HermesApiOptions;
  private child: ChildProcess | null = null;
  private host: Promise<{ base: string; token: string }> | null = null;

  constructor(options: HermesApiOptions) {
    this.options = options;
  }

  /** The working folder Hermes's file routes are locked to, as the server named it. */
  get filesRoot(): string | undefined {
    return this.options.filesRoot;
  }

  /** Calls `path` (`/api/...`) and validates the JSON answer with `schema`. */
  async request<T>(method: string, path: string, request: HermesApiRequest<T>): Promise<T> {
    const response = await this.fetch(method, path, {
      profile: request.profile,
      query: request.query,
      timeoutMs: request.timeoutMs,
      ...(request.body === undefined
        ? {}
        : {
            body: JSON.stringify(request.body),
            headers: { "content-type": "application/json" },
          }),
    });
    const text = await response.text();
    const json: unknown = text ? JSON.parse(text) : null;
    return request.schema.parse(json);
  }

  /**
   * Calls `path` and returns the raw response for binary bodies (audio, files) and streams. A
   * response outside 2xx is raised as a {@link HermesApiError}.
   */
  async fetch(
    method: string,
    path: string,
    init: {
      profile?: string;
      query?: HermesApiRequest<unknown>["query"];
      body?: RequestInit["body"];
      headers?: Record<string, string>;
      timeoutMs?: number;
      signal?: AbortSignal;
    } = {},
  ): Promise<Response> {
    if (!path.startsWith("/api/") && path !== ROUTE_LIST_PATH)
      throw new Error(`Not a Hermes API path: ${path}`);
    // Hermes hands a plugin request with `?profile=` to that profile's own plugin host, where the
    // plugin may be off and no socket is served, so Novogent's plugin takes the Bot in the body.
    if (init.profile !== undefined && path.startsWith(NOVOGENT_PLUGIN_ROUTES))
      throw new Error(`Name the Bot in the body of ${path}, not as its profile`);
    const { base, token } = await this.start();
    const url = new URL(path, base);
    if (init.profile !== undefined) {
      assertProfileName(init.profile);
      url.searchParams.set("profile", init.profile);
    }
    for (const [key, value] of Object.entries(init.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const timeout = AbortSignal.timeout(init.timeoutMs ?? DEFAULT_TIMEOUT_MS);
    const response = await fetch(url, {
      method,
      body: init.body,
      headers: { ...init.headers, "X-Hermes-Session-Token": token },
      signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      let detail: unknown = text;
      try {
        detail = text ? JSON.parse(text) : undefined;
      } catch {
        // Keep the plain text.
      }
      throw new HermesApiError(
        `Hermes API ${method} ${url.pathname} answered ${response.status}${describeDetail(detail)}`,
        response.status,
        detail,
      );
    }
    return response;
  }

  /**
   * Opens a WebSocket on `path` (`/api/...`) once it is connected. The session token rides in the
   * query string, where Hermes's loopback gate reads a socket's credential; the URL never leaves
   * this function.
   */
  async socket(path: string, query: Record<string, string> = {}): Promise<WebSocket> {
    if (!path.startsWith("/api/")) throw new Error(`Not a Hermes API path: ${path}`);
    const { base, token } = await this.start();
    const url = new URL(path, base);
    url.protocol = "ws:";
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    url.searchParams.set("token", token);
    const socket = new WebSocket(url, { perMessageDeflate: false, maxPayload: 1 << 20 });
    await new Promise<void>((resolve, reject) => {
      socket.once("open", () => {
        socket.removeAllListeners("error");
        // An error after the open is followed by a close, which the caller watches.
        socket.on("error", () => {});
        resolve();
      });
      socket.once("error", () => reject(new HermesApiError(`Hermes API socket ${path} failed`, 0)));
    });
    return socket;
  }

  /**
   * Stops the API host this server started and resolves once it has ended, killing it after
   * `stopTimeoutMs`. The service manager leaves the server's other processes alone (Hermes's
   * gateway must outlive a restart), so nothing else stops the host; its record goes when it exits.
   */
  close(): Promise<void> {
    const child = this.child;
    this.child = null;
    this.host = null;
    const pid = child?.pid;
    if (!child || pid === undefined || child.exitCode !== null || child.signalCode !== null)
      return Promise.resolve();
    const signal = (name: NodeJS.Signals) => {
      try {
        process.kill(-pid, name);
      } catch {
        child.kill(name);
      }
    };
    return new Promise<void>((resolve) => {
      const timer = setTimeout(
        () => signal("SIGKILL"),
        this.options.stopTimeoutMs ?? STOP_TIMEOUT_MS,
      );
      timer.unref();
      child.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
      signal("SIGTERM");
    });
  }

  private start(): Promise<{ base: string; token: string }> {
    this.host ??= this.spawnHost().catch((error: unknown) => {
      this.host = null;
      throw error;
    });
    return this.host;
  }

  private spawnHost(): Promise<{ base: string; token: string }> {
    const { install } = this.options;
    const token = randomBytes(32).toString("base64url");
    const port = this.options.port ?? 0;
    stopOrphanedHosts(install);
    // --isolated: never attach to, or route through, a dashboard someone else runs on this machine.
    const child = spawn(
      install.bin,
      ["serve", "--isolated", "--host", "127.0.0.1", "--port", String(port), "--skip-build"],
      {
        env: {
          ...hermesProcessEnv(install),
          HERMES_DASHBOARD_SESSION_TOKEN: token,
          // Without it Hermes's file routes would browse the whole home folder of this account.
          ...(this.options.filesRoot
            ? { HERMES_DASHBOARD_FILES_ROOT: this.options.filesRoot }
            : {}),
        },
        stdio: ["ignore", "pipe", "pipe"],
        detached: true,
      },
    );
    this.child = child;
    if (child.pid !== undefined) {
      const pid = child.pid;
      recordHost(install, pid);
      // A server that exits on its own (a crash included) stops its host on the way out.
      const stop = () => this.child === child && void this.close();
      process.once("exit", stop);
      child.once("exit", () => {
        process.off("exit", stop);
        forgetHost(install, pid);
      });
    }
    const timeoutMs = this.options.startTimeoutMs ?? 120_000;

    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        fail(new Error(`hermes serve did not become ready within ${timeoutMs} ms`));
      }, timeoutMs);
      const fail = (error: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        void this.close();
        reject(error);
      };
      const onLine = (line: string) => {
        const ready = READY.exec(line);
        if (ready && !settled) {
          settled = true;
          clearTimeout(timer);
          resolve({ base: `http://127.0.0.1:${ready[1]}`, token });
        }
        if (line.trim()) this.log(line);
      };
      lines(child.stdout, onLine);
      lines(child.stderr, (line) => {
        if (line.trim()) this.log(line);
      });
      child.once("error", (error) => fail(error));
      child.once("exit", (code, signal) => {
        if (this.child === child) {
          this.child = null;
          this.host = null;
        }
        fail(new Error(`hermes serve exited (${signal ?? code}) before it was ready`));
        if (settled) this.log(`hermes serve exited (${signal ?? code})`);
      });
    });
  }

  private log(line: string): void {
    this.options.log?.(`[hermes:api] ${line}`);
  }
}

function lines(stream: NodeJS.ReadableStream | null, onLine: (line: string) => void): void {
  if (!stream) return;
  let rest = "";
  stream.setEncoding("utf8");
  stream.on("data", (chunk: string) => {
    rest += chunk;
    const parts = rest.split("\n");
    rest = parts.pop() ?? "";
    for (const part of parts) onLine(part);
  });
}

function describeDetail(detail: unknown): string {
  if (detail && typeof detail === "object" && "detail" in detail) {
    const value = (detail as { detail: unknown }).detail;
    if (typeof value === "string") return `: ${value}`;
  }
  return "";
}
