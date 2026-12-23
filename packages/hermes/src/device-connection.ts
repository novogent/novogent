import { z } from "zod";

import {
  loadRequestChannel,
  type GatewayGrant,
  type RawServerRequest,
  type RequestChannel,
} from "./gateway-module";

// A person's own computer behind one conversation (ADR-031). Hermes moves every chat of a connection
// to the computer that connection declares, so the Bot's shared connection never declares one: each
// computer gets a connection of its own, attached to that one conversation. This module runs nothing
// and decides nothing; whoever opens the connection answers its requests.

/** What Hermes is told of the computer before anybody consented: nothing that names it or its user. */
export interface Computer {
  /**
   * Random, made for one workspace, account, Bot, computer and conversation. Hermes withdraws a
   * computer from every chat that has the same ID, and moves chats between its connections.
   */
  id: string;
  os: "macos" | "windows" | "linux";
  arch: "arm64" | "x64";
}

const OS_NAMES = { macos: "macOS", windows: "Windows", linux: "Linux" } as const;

/** Hermes writes this into the Bot's instructions, and builds its tools from it. */
export const describeComputer = ({ id, os, arch }: Computer) => ({
  device_id: id,
  mode: "ask",
  os,
  os_version: OS_NAMES[os],
  arch,
  hostname: "",
  username: "",
  // The computer's own shell expands `~`. Without a folder Hermes would read `notes.txt` as `/notes.txt`.
  home: "~",
  cwd: "~",
  shell: os === "windows" ? "Git Bash" : "bash",
  shell_available: true,
  temp_dir: "/tmp",
  computer_use: false,
});

const addressed = z.object({
  session_id: z.string(),
  device_id: z.string(),
  profile: z.string().nullish(),
});
const requests = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("device.authorize"),
    params: z.object({
      tool: z.string().max(64),
      summary: z.string().max(500),
      detail: z.string().max(1_000_000).nullish(),
    }),
  }),
  z.object({
    method: z.literal("device.exec"),
    params: z.object({
      exec_id: z.string().min(1).max(64),
      grant: z.string().max(200),
      command: z.string(),
      login: z.boolean().default(false),
      timeout_s: z.number().int().min(1).max(86_400).default(180),
      stdin: z.string().nullish(),
      cwd: z.string().max(4096).nullish(),
    }),
  }),
  z.object({
    method: z.literal("device.cancel"),
    params: z.object({ exec_id: z.string().min(1).max(64) }),
  }),
  z.object({
    method: z.literal("device.release"),
    params: z.object({ grant: z.string().max(200) }),
  }),
]);
/** What Hermes asks of the computer, for the conversation the connection is attached to. */
export type DeviceRequest = z.infer<typeof requests>;

/** Hermes's codes: the computer refused, it is another one, or it could not do it. */
export const DEVICE_REFUSED = 4403;
const DEVICE_OTHER = 4404;
const DEVICE_FAILED = 4500;

/** Thrown by an `answer` that refuses; any other error tells Hermes only that it did not work. */
export class DeviceRefused extends Error {
  override name = "DeviceRefused";
}

export interface DeviceConnectionOptions {
  agentDir: string;
  profile: string;
  /** The conversation's runtime session ID. */
  session: string;
  computer: Computer;
  connect: () => Promise<GatewayGrant>;
  client?: { name: string; version?: string };
  /** Answers one request with Hermes's result for its method. `signal` ends with the connection. */
  answer: (request: DeviceRequest, signal: AbortSignal) => Promise<Record<string, unknown>>;
  log: (line: string) => void;
  signal: AbortSignal;
}

const OPEN_MS = 60_000;
const WITHDRAW_MS = 5_000;
const capabilities = z.object({ device_bridge: z.literal(true) });
/** The shared gateway sends no ready frame, and Hermes's channel declares its computer after one. */
const READY = JSON.stringify({ method: "event", params: { type: "gateway.ready" } });

/**
 * One computer on one conversation. It ends with its socket and never comes back by itself: a turn
 * that outlives it gets no computer, and the next message opens another.
 */
export class DeviceConnection {
  private readonly lifetime = new AbortController();
  private channel: RequestChannel | null = null;
  private socket: WebSocket | null = null;

  private constructor(private readonly options: DeviceConnectionOptions) {}

  /** Declares the computer, then attaches it to the conversation, in that order. */
  static async open(options: DeviceConnectionOptions): Promise<DeviceConnection> {
    const connection = new DeviceConnection(options);
    try {
      await connection.start();
      return connection;
    } catch (error) {
      connection.end();
      throw error;
    }
  }

  /** Aborts once the computer is no longer reachable through this connection. */
  get closed(): AbortSignal {
    return this.lifetime.signal;
  }

  /**
   * Takes the computer away from the conversation. Hermes then refuses its calls at once and says
   * the computer was turned off, where a dropped socket alone would read as a computer not reached.
   */
  async close(): Promise<void> {
    if (!this.closed.aborted)
      await this.channel
        ?.request(
          "client.capabilities",
          { device: { device_id: this.options.computer.id, mode: "off" } },
          WITHDRAW_MS,
        )
        .catch(() => undefined);
    this.end();
  }

  private end(): void {
    if (this.closed.aborted) return;
    this.lifetime.abort();
    this.channel?.detach(new Error("The connection to Hermes ended"));
    this.socket?.close();
  }

  private async start(): Promise<void> {
    const { agentDir, computer, session, signal } = this.options;
    signal.throwIfAborted();
    signal.addEventListener("abort", () => this.end(), { once: true, signal: this.closed });
    const Channel = await loadRequestChannel(agentDir);
    const { url, protocols } = await this.options.connect();
    this.closed.throwIfAborted();
    const device = describeComputer(computer);
    const channel = new Channel({
      clientIdentity: () => this.options.client ?? null,
      requestTimeoutMs: OPEN_MS,
      unrefTimers: true,
      userDevice: () => device,
    });
    this.channel = channel;
    // Listened for before the socket opens: Hermes may ask as soon as the conversation is attached.
    channel.onRequest((request) => void this.receive(request));
    await this.dial(channel, url, protocols);
    channel.handleFrame(READY);
    await channel.waitForCapabilities();
    // The channel declares the computer too, and keeps a refusal of it to itself.
    capabilities.parse(await channel.request("client.capabilities", { device }));
    await channel.request("session.resume", { session_id: session, omit_messages: true });
    this.closed.throwIfAborted();
  }

  private dial(channel: RequestChannel, url: string, protocols: string[]): Promise<void> {
    const socket = new WebSocket(url, protocols);
    this.socket = socket;
    channel.attach({ send: (text) => socket.send(text) });
    socket.addEventListener("message", ({ data }) => {
      if (typeof data === "string" && !this.closed.aborted) channel.handleFrame(data);
    });
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.end(), OPEN_MS);
      this.closed.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new Error("The connection to Hermes did not open"));
      });
      socket.addEventListener("open", () => {
        clearTimeout(timer);
        resolve();
      });
      socket.addEventListener("error", () => this.end());
      socket.addEventListener("close", () => this.end());
    });
  }

  private async receive(request: RawServerRequest): Promise<void> {
    if (!request.method.startsWith("device.")) {
      // Hermes asks every connection of the chat, and this answer leaves a question to the shared one.
      request.fail(-32601, `Novogent does not answer ${request.method} here`);
      return;
    }
    const { computer, profile, session } = this.options;
    const to = addressed.safeParse(request.params);
    if (!to.success || to.data.session_id !== session || to.data.profile !== profile) {
      this.refuse(request, DEVICE_REFUSED, "This computer is not in that conversation");
      return;
    }
    if (to.data.device_id !== computer.id) {
      this.refuse(request, DEVICE_OTHER, "This is another computer");
      return;
    }
    const asked = requests.safeParse(request);
    if (!asked.success) {
      this.refuse(request, DEVICE_FAILED, "Novogent does not know this request");
      return;
    }
    try {
      const result = await this.options.answer(asked.data, this.closed);
      if (!this.closed.aborted) request.respond(result);
    } catch (error) {
      if (this.closed.aborted) return;
      if (error instanceof DeviceRefused) this.refuse(request, DEVICE_REFUSED, error.message);
      else this.refuse(request, DEVICE_FAILED, "The computer could not do this");
    }
  }

  private refuse(request: RawServerRequest, code: number, message: string): void {
    this.options.log(`${request.method} refused (${code})`);
    request.fail(code, message);
  }
}
