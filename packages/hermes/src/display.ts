import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";

import WebSocket from "ws";
import { z } from "zod";

import type { HermesApi } from "./api";
import type { BotConnection } from "./connection";
import { loadGatewayClient, type GatewayGrant, type RawServerRequest } from "./gateway-module";
import { hermesProcessEnv, type HermesInstall } from "./install";
import { assertProfileName } from "./profile-name";
import { attachGrantSchema } from "./schemas";
import { gatewayErrorCode } from "./vault";

// A Bot's computer is Hermes's Bot Screen: an Xvnc + Xfce desktop per profile on the Hermes host,
// which the Bot's `computer_use` and headed browser act on. Every `display.*` gateway method is
// answered by an older handler at the installed version (`tui_gateway/methods_display.py`), so a
// refusal (-32601) means "not on this Hermes". The lease is the whole control model: while a person
// holds it, Hermes refuses the Bot's screen tools and passes keys and pointer only from the holder.
//
//   display.status, display.thumbnail, display.start, display.stop    the screen and a still of it
//   display.observe, display.lease.acquire, display.lease.release      watching and taking over
//   display.install (events display.install.log/.done, request display.install.sudo)   setting up
//
// A viewer id `display.observe` mints is a capability valid only on the connection that minted it,
// so this server keeps them (`screenViewers`) and never hands one to a client. The observe ticket
// is single-use authority for `/api/display/ws` and never leaves this module.

const run = promisify(execFile);

const leaseSchema = z.object({
  holder: z.enum(["agent", "human"]),
  viewer_hash: z.string().nullish(),
  since: z.number(),
  epoch: z.number(),
  reason: z.string().nullish(),
});

const statusSchema = z.object({
  supported: z.boolean(),
  installed: z.boolean(),
  missing: z.array(z.string()),
  running: z.boolean(),
  geometry: z.string(),
  install_command: z.string().nullish(),
  browser: z.string().nullish(),
  blocker: z.string().nullish(),
  memory_available_mb: z.number().nullish(),
  placement: z.string().nullish(),
  lease: leaseSchema,
  profile_key: z.string(),
});

const thumbnailSchema = z.object({
  data_url: z.string().nullish(),
  suppressed: z.string().nullish(),
});
const observeSchema = statusSchema.extend({
  ticket: z.string().min(1),
  path: z.literal("/api/display/ws"),
  viewer_id: z.string().min(1),
});
const leaseResultSchema = z.object({ lease: leaseSchema });
const installStartSchema = z.object({ started: z.boolean(), command: z.string().nullish() });
const installLogSchema = z.object({ profile_key: z.string(), line: z.string() });
const installDoneSchema = z.object({
  profile_key: z.string(),
  code: z.number(),
  status: z.unknown().optional(),
});
const sudoSchema = z.object({ profile_key: z.string() });
const refusalSchema = z.object({ data: z.object({ code: z.string() }) });
const ensureSchema = z.object({
  state: z.string(),
  endpoint: z.object({ api_origin: z.string() }).nullish(),
});
const screenConfigSchema = z.object({
  browser: z.object({ headed: z.unknown() }).partial().nullish(),
  bot_desktop: z.object({ auto_start: z.unknown() }).partial().nullish(),
});

/** Who has the screen: the Bot itself, or a person (named only by the hash of their viewer id). */
export interface ScreenLease {
  holder: "bot" | "person";
  viewerHash: string | null;
  /** When it last changed hands, in seconds since the epoch. */
  since: number;
  /** Moves on every change of hands. */
  epoch: number;
  /** What the person said they took it for, or what the Bot asked for. */
  reason: string;
}

/** One Bot's screen as Hermes reports it. */
export interface ScreenStatus {
  /** The Hermes host can have a screen at all (Linux). */
  supported: boolean;
  /** The desktop packages are on the host. */
  installed: boolean;
  /** Programs the screen still needs. */
  missing: string[];
  running: boolean;
  size: { width: number; height: number };
  /** The command that installs what is missing, as Hermes would run it. */
  installCommand: string | null;
  /** The browser the screen's dock opens, when there is one that can draw a window. */
  browser: string | null;
  /** Why starting it would be refused now, in Hermes's words (low memory). */
  blocker: string | null;
  memoryAvailableMb: number | null;
  /** `gateway` or `terminal:<backend>`: where the desktop runs. */
  placement: string;
  lease: ScreenLease;
  /** The Hermes home this screen belongs to; Hermes names it in its events. */
  profileKey: string;
}

export type ScreenFailure =
  /** This Hermes has no `display.*` methods. */
  | "unavailable"
  | "not_running"
  /** A person holds the screen, or the viewer was not minted on this connection. */
  | "not_yours"
  /** An install is already running. */
  | "busy"
  | "failed";

export class ScreenError extends Error {
  override name = "ScreenError";
  constructor(
    readonly reason: ScreenFailure,
    options?: { cause?: unknown },
  ) {
    super(`Screen refused: ${reason}`, options);
  }
}

function screenFailure(error: unknown): ScreenError {
  if (gatewayErrorCode(error) === -32601) return new ScreenError("unavailable", { cause: error });
  const refusal = refusalSchema.safeParse(error);
  if (refusal.success && refusal.data.data.code === "viewer_mismatch") {
    return new ScreenError("not_yours", { cause: error });
  }
  const message = error instanceof Error ? error.message : "";
  if (/not running/i.test(message)) return new ScreenError("not_running", { cause: error });
  if (/already running/i.test(message)) return new ScreenError("busy", { cause: error });
  return new ScreenError("failed", { cause: error });
}

function sizeOf(geometry: string): { width: number; height: number } {
  const [width, height] = geometry.split("x").map(Number);
  return width && height && width > 0 && height > 0
    ? { width, height }
    : { width: 1440, height: 900 };
}

function toLease(lease: z.infer<typeof leaseSchema>): ScreenLease {
  return {
    holder: lease.holder === "human" ? "person" : "bot",
    viewerHash: lease.holder === "human" ? (lease.viewer_hash ?? null) : null,
    since: lease.since,
    epoch: lease.epoch,
    reason: lease.reason ?? "",
  };
}

function toStatus(raw: z.infer<typeof statusSchema>): ScreenStatus {
  return {
    supported: raw.supported,
    installed: raw.installed,
    missing: raw.missing,
    running: raw.running,
    size: sizeOf(raw.geometry),
    installCommand: raw.install_command ?? null,
    browser: raw.browser ?? null,
    blocker: raw.blocker ?? null,
    memoryAvailableMb: raw.memory_available_mb ?? null,
    placement: raw.placement ?? "gateway",
    lease: toLease(raw.lease),
    profileKey: raw.profile_key,
  };
}

/** A `display.*` call for this Bot's own screen; a refusal becomes a `ScreenError`. */
const screenCall = <T>(
  bot: BotConnection,
  method: string,
  params: Record<string, unknown>,
  schema: z.ZodType<T>,
): Promise<T> =>
  bot.call(method, { ...params, profile: bot.profile }, schema).catch((error: unknown) => {
    throw error instanceof z.ZodError ? error : screenFailure(error);
  });

/** The hash Hermes names a lease holder by: the first 12 hex digits of SHA-256 of the viewer id. */
export function viewerHash(viewerId: string): string {
  return createHash("sha256").update(viewerId).digest("hex").slice(0, 12);
}

export async function screenStatus(bot: BotConnection): Promise<ScreenStatus> {
  return toStatus(await screenCall(bot, "display.status", {}, statusSchema));
}

/**
 * One JPEG still of the screen as a data URL. Hermes sends none while the screen is off, and none
 * while a person holds it (`hidden`), because the picture could show what they type.
 */
export async function screenStill(
  bot: BotConnection,
): Promise<{ picture: string | null; hidden: boolean }> {
  const result = await screenCall(bot, "display.thumbnail", {}, thumbnailSchema);
  const picture = result.data_url?.startsWith("data:image/jpeg;base64,") ? result.data_url : null;
  return { picture, hidden: Boolean(result.suppressed) };
}

const starting = new WeakSet<BotConnection>();

/** Whether this server is waiting for Hermes to bring the Bot's screen up. */
export const screenStarting = (bot: BotConnection): boolean => starting.has(bot);

/** Starts the screen; Hermes answers once the desktop is up. */
export async function startScreen(bot: BotConnection): Promise<ScreenStatus> {
  starting.add(bot);
  try {
    return toStatus(await screenCall(bot, "display.start", {}, statusSchema));
  } finally {
    starting.delete(bot);
  }
}

/** Stops the screen. Refused (`not_yours`) while a person holds it, unless `force`. */
export async function stopScreen(bot: BotConnection, force = false): Promise<ScreenStatus> {
  return toStatus(
    await screenCall(bot, "display.stop", force ? { force: true } : {}, statusSchema),
  );
}

/**
 * Stops a screen that runs where the Bot's commands do (a container, another computer) before they
 * move. Hermes keeps that place on record and, once the commands run elsewhere, refuses every
 * `display.*` call, the stop included, until they are back there. A screen it already refuses that
 * way does not hold the move up, because moving back repairs it; a Hermes with no answer does.
 */
export async function stopScreenForMove(bot: BotConnection): Promise<void> {
  let status: ScreenStatus;
  try {
    status = await screenStatus(bot);
  } catch (error) {
    if (error instanceof ScreenError && gatewayErrorCode(error.cause) !== null) return;
    throw error;
  }
  if (status.running && status.placement !== "gateway") await stopScreen(bot, true);
}

/**
 * Gives the screen to the person behind `viewerId`: the Bot's screen tools wait until it is handed
 * back. `not_yours` means the viewer id was minted on a connection that has since been replaced.
 */
export async function takeScreen(
  bot: BotConnection,
  viewerId: string,
  reason = "",
): Promise<ScreenLease> {
  const result = await screenCall(
    bot,
    "display.lease.acquire",
    { viewer_id: viewerId, ...(reason ? { reason } : {}) },
    leaseResultSchema,
  );
  return toLease(result.lease);
}

/**
 * Hands the screen back to the Bot. With a viewer id only that holder's lease is released; `force`
 * releases whoever holds it (a stale lease nobody can give back).
 */
export async function returnScreen(
  bot: BotConnection,
  options: { viewerId?: string; force?: boolean },
): Promise<ScreenLease> {
  const result = await screenCall(
    bot,
    "display.lease.release",
    {
      ...(options.viewerId ? { viewer_id: options.viewerId } : {}),
      ...(options.force ? { force: true } : {}),
    },
    leaseResultSchema,
  );
  return toLease(result.lease);
}

/** Whether the Bot's browser opens on its screen, and whether the screen starts when it is needed. */
export interface ScreenSettings {
  browserOnScreen: boolean;
  startWhenNeeded: boolean;
}

const yes = (value: unknown) =>
  value === true || (typeof value === "string" && /^(true|1|yes|on)$/i.test(value.trim()));

export async function screenSettings(api: HermesApi, profile: string): Promise<ScreenSettings> {
  const config = await api.request("GET", "/api/config", { profile, schema: screenConfigSchema });
  return {
    browserOnScreen: yes(config.browser?.headed),
    startWhenNeeded: yes(config.bot_desktop?.auto_start),
  };
}

/**
 * Opens the Bot's browser on its screen (`browser.headed`), with the screen starting by itself on
 * the Bot's first browser or computer use (`bot_desktop.auto_start`), or turns both off. Hermes
 * deep-merges the body into the profile's config, so nothing else changes.
 */
export async function setBrowserOnScreen(api: HermesApi, profile: string, on: boolean) {
  await api.request("PUT", "/api/config", {
    profile,
    body: { config: { browser: { headed: on }, bot_desktop: { auto_start: on } } },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/** A viewer of one Bot's screen in one browser page, as this server knows it. */
export interface ScreenViewer {
  /** The page's own random key, which it sends with every call. */
  readonly key: string;
  /** The account the key belongs to; another account presenting it is refused. */
  readonly owner: string;
  /** The viewer id Hermes minted for it on the Bot's connection; never leaves this server. */
  viewerId: string | null;
  lastSeen: number;
  /** Closes its live view so the page connects again (after its viewer id changed). */
  reconnect: (() => void) | null;
}

const MAX_VIEWERS_PER_BOT = 200;

/**
 * The viewers this server minted Hermes viewer ids for, per Bot connection. A connection that is
 * replaced takes its viewers with it, as Hermes forgets the ids it minted there.
 */
export class ScreenViewers {
  private readonly byBot = new WeakMap<BotConnection, Map<string, ScreenViewer>>();

  /** The viewer for a page key, made on first use; null when the key is another account's. */
  claim(bot: BotConnection, key: string, owner: string): ScreenViewer | null {
    const viewers = this.viewersOf(bot);
    const known = viewers.get(key);
    if (known) {
      if (known.owner !== owner) return null;
      known.lastSeen = Date.now();
      return known;
    }
    if (viewers.size >= MAX_VIEWERS_PER_BOT) {
      const oldest = [...viewers.values()]
        .filter((viewer) => !viewer.reconnect)
        .toSorted((a, b) => a.lastSeen - b.lastSeen)[0];
      if (!oldest) return null;
      viewers.delete(oldest.key);
    }
    const viewer: ScreenViewer = {
      key,
      owner,
      viewerId: null,
      lastSeen: Date.now(),
      reconnect: null,
    };
    viewers.set(key, viewer);
    return viewer;
  }

  /** The account whose viewer holds the lease, when one of this server's viewers does. */
  holderOf(bot: BotConnection, lease: ScreenLease): { owner: string; key: string } | null {
    if (lease.holder !== "person" || !lease.viewerHash) return null;
    for (const viewer of this.viewersOf(bot).values()) {
      if (viewer.viewerId && viewerHash(viewer.viewerId) === lease.viewerHash) {
        return { owner: viewer.owner, key: viewer.key };
      }
    }
    return null;
  }

  private viewersOf(bot: BotConnection): Map<string, ScreenViewer> {
    let viewers = this.byBot.get(bot);
    if (!viewers) {
      viewers = new Map();
      this.byBot.set(bot, viewers);
    }
    return viewers;
  }
}

/** This server's screen viewers, shared by the API and the live view relay. */
export const screenViewers = new ScreenViewers();

/**
 * Mints a viewer id for `viewer` (keeping the one it had while the connection still knows it).
 * Hermes refuses a lease call with an id minted on a replaced connection, so a caller retries once
 * after this.
 */
export async function observeViewer(bot: BotConnection, viewer: ScreenViewer): Promise<string> {
  const before = viewer.viewerId;
  await observe(bot, viewer);
  // A live view opened with the old id would be refused input: it connects again with the new one.
  if (before && before !== viewer.viewerId) viewer.reconnect?.();
  return viewer.viewerId ?? "";
}

async function observe(bot: BotConnection, viewer: ScreenViewer) {
  const result = await screenCall(
    bot,
    "display.observe",
    viewer.viewerId ? { viewer_id: viewer.viewerId } : {},
    observeSchema,
  );
  viewer.viewerId = result.viewer_id;
  return result;
}

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);
const origins = new Map<string, Promise<string>>();

/**
 * The gateway's own origin (`http://127.0.0.1:<port>`), where `/api/display/ws` is served beside the
 * gateway's `/api/ws`. `hermes gateway ensure --json` prints it without minting a ticket.
 */
function gatewayOrigin(install: HermesInstall, profile: string): Promise<string> {
  assertProfileName(profile);
  const key = `${install.home ?? ""}\n${profile}`;
  let pending = origins.get(key);
  if (!pending) {
    pending = (async () => {
      const { stdout } = await run(
        install.bin,
        ["-p", profile, "gateway", "ensure", "--json", "--timeout", "30"],
        { env: hermesProcessEnv(install), timeout: 60_000, maxBuffer: 1 << 20 },
      );
      const verdict = ensureSchema.parse(JSON.parse(stdout));
      const origin = new URL(verdict.endpoint?.api_origin ?? "");
      if (
        verdict.state !== "ready" ||
        origin.protocol !== "http:" ||
        !LOOPBACK.has(origin.hostname)
      ) {
        throw new ScreenError("failed");
      }
      return origin.origin;
    })();
    origins.set(key, pending);
    pending.catch(() => origins.delete(key));
  }
  return pending;
}

/**
 * Opens the screen's raw RFB stream for `viewer`: a fresh single-use ticket from `display.observe`,
 * redeemed at once on the gateway's `/api/display/ws`. Hermes passes keys and pointer from this
 * socket only while the viewer holds the lease. The ticket rides in the query string because the
 * route reads it there; it exists only inside this function.
 */
export async function openScreenStream(
  install: HermesInstall,
  bot: BotConnection,
  viewer: ScreenViewer,
): Promise<WebSocket> {
  // The origin first: the ticket lives 30 s, so nothing slow runs between minting and redeeming it.
  const origin = await gatewayOrigin(install, bot.profile);
  const result = await observe(bot, viewer);
  const url = `${origin.replace(/^http/, "ws")}${result.path}?display_ticket=${encodeURIComponent(result.ticket)}`;
  const socket = new WebSocket(url, { perMessageDeflate: false, maxPayload: 4 << 20 });
  socket.binaryType = "nodebuffer";
  await new Promise<void>((resolve, reject) => {
    const failed = () => {
      origins.delete(`${install.home ?? ""}\n${bot.profile}`);
      reject(new ScreenError("failed"));
    };
    socket.once("open", () => {
      socket.off("error", failed);
      resolve();
    });
    socket.once("error", failed);
  });
  return socket;
}

/** How a setup on the Hermes host ended: 0 installed, -1 cancelled, -2 no sudo on the host. */
export interface InstallEnd {
  code: number;
  status: ScreenStatus | null;
}

export interface InstallWatch {
  /** One line of the package manager's output. */
  line(text: string): void;
  /**
   * Hermes needs the machine's sudo password. `answer` sends what the person typed straight to
   * Hermes (null declines); nothing here keeps it.
   */
  password(answer: (value: string | null) => void): void;
  done(end: InstallEnd): void;
}

// Hermes stops its package manager after 900 s; a little longer covers the trip back.
const INSTALL_GIVE_UP_MS = 17 * 60_000;

/**
 * Installs the screen's packages on the Hermes host with Hermes's own installer (`display.install`).
 * The sudo prompt reaches only the connection that started the install and its log is a broadcast,
 * so the install runs on a gateway connection of its own that lives until the install ends.
 * Returns the command Hermes runs, or throws `busy` when an install is already running.
 */
export async function installScreen(
  install: HermesInstall,
  profile: string,
  watch: InstallWatch,
  signal?: AbortSignal,
): Promise<{ command: string | null }> {
  assertProfileName(profile);
  const Client = await loadGatewayClient(install.agentDir);
  signal?.throwIfAborted();
  const gateway = new Client({
    connect: (start, recover) => attachGrant(install, profile, start, recover),
    client: { name: "novogent", version: "0.0.1" },
  });
  let key: string | null = null;
  let ended = false;
  const abort = () => end({ code: -9, status: null });
  const end = (result: InstallEnd) => {
    if (ended) return;
    ended = true;
    clearTimeout(giveUp);
    signal?.removeEventListener("abort", abort);
    gateway.kill("novogent: screen setup ended");
    watch.done(result);
  };
  const giveUp = setTimeout(() => end({ code: -9, status: null }), INSTALL_GIVE_UP_MS);
  giveUp.unref();
  signal?.addEventListener("abort", abort, { once: true });

  gateway.on("event", (event) => {
    if (event.type === "display.install.log") {
      const log = installLogSchema.safeParse(event.payload);
      if (log.success && log.data.profile_key === key && log.data.line.trim()) {
        watch.line(log.data.line.trim());
      }
    } else if (event.type === "display.install.done") {
      const done = installDoneSchema.safeParse(event.payload);
      if (!done.success || done.data.profile_key !== key) return;
      const status = statusSchema.safeParse(done.data.status);
      end({ code: done.data.code, status: status.success ? toStatus(status.data) : null });
    }
  });
  gateway.on("request", (request: RawServerRequest) => {
    const sudo =
      request.method === "display.install.sudo" ? sudoSchema.safeParse(request.params) : null;
    if (!sudo?.success || sudo.data.profile_key !== key) {
      request.fail(-32601, `Novogent does not answer ${request.method} here`);
      return;
    }
    let answered = false;
    watch.password((value) => {
      if (answered) return;
      answered = true;
      request.respond({ value: value ?? "" });
    });
  });
  gateway.start();
  gateway.drain();

  try {
    const status = statusSchema.parse(await gateway.request("display.status", { profile }));
    signal?.throwIfAborted();
    key = status.profile_key;
    const started = installStartSchema.parse(
      await gateway.request("display.install", { profile }, 60_000),
    );
    signal?.throwIfAborted();
    if (!started.started) throw new ScreenError("failed");
    return { command: started.command ?? null };
  } catch (error) {
    ended = true;
    clearTimeout(giveUp);
    signal?.removeEventListener("abort", abort);
    gateway.kill("novogent: screen setup refused");
    throw error instanceof ScreenError || error instanceof z.ZodError
      ? error
      : screenFailure(error);
  }
}

/** `hermes gateway attach --json` for the setup connection; the ticket stays inside the grant. */
async function attachGrant(
  install: HermesInstall,
  profile: string,
  start: boolean,
  recover: boolean,
): Promise<GatewayGrant> {
  const flags = start ? ["--start"] : recover ? ["--recover"] : [];
  let stdout: string;
  try {
    ({ stdout } = await run(install.bin, ["-p", profile, "gateway", "attach", "--json", ...flags], {
      env: hermesProcessEnv(install),
      timeout: 120_000,
      maxBuffer: 1 << 20,
    }));
  } catch {
    // The failure's own output stays here: a refusal carries no ticket, but nothing is passed on.
    throw new Error(`hermes gateway attach failed for profile ${profile}`);
  }
  const grant = attachGrantSchema.parse(JSON.parse(stdout));
  return {
    url: grant.url,
    protocols: grant.protocols,
    profile_id: grant.endpoint.profile_id,
    instance_id: grant.endpoint.instance_id,
  };
}
