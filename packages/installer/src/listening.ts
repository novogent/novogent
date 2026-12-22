import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { chmodSync, rmSync } from "node:fs";
import {
  connect,
  createServer,
  type AddressInfo,
  type NetConnectOpts,
  type Socket,
} from "node:net";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { releaseAccess, TAILSCALE_OFF, tailscaleServe } from "./access";
import { listeningFile, listeningPort, proofOf, waitForServer, type Listening } from "./finish";
import { layoutOf, serverSocket, type Layout } from "./layout";
import { run } from "./run";
import { readInstallation, readState, writeAtomic, type Access, type InstallState } from "./state";
import { connectorCommand, findCloudflared, writeTunnelConfig } from "./steps/cloudflare";
import { servicesFor, stopTunnelNow, type Services, type ServiceSpec } from "./steps/service";
import { readWorkspaces } from "./workspaces";

// A tunnel, or Tailscale, sends the company's visitors to this computer whether or not Novogent
// runs. A loopback port the server left is free for every account of the computer, so whoever took
// it would receive their sign-ins. The server therefore proves which port it holds, gives tunnels a
// socket only its owner can open, and closes what still needs the port while it is down.

interface Installed {
  layout: Layout;
  state: InstallState;
}

type Log = (line: string) => void;

const words = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * The installation at `layout` and its workspaces; none in a container or in development. A
 * workspace whose record cannot be read is offline and left out, so the others open and close.
 */
function installedAt(layout: Layout, log: Log = console.error): Installed[] {
  const state = readInstallation(layout);
  if (!state) return [];
  const children = readWorkspaces(layout.home, state.port).flatMap(({ id }) => {
    const child = layoutOf(join(layout.home, "workspaces", id));
    try {
      const saved = readState(child);
      return saved ? [{ layout: child, state: saved }] : [];
    } catch (error) {
      log(`${child.state} cannot be read, so its remote access stays as it is: ${words(error)}`);
      return [];
    }
  });
  return [{ layout, state }, ...children];
}

/** Whether a connector may still reach the server by its port: a dashboard says so, not a file. */
export const tunnelNeedsPort = (layout: Layout, access: Access) =>
  access.kind === "cloudflare-token" || (access.kind === "cloudflare" && !serverSocket(layout));

/**
 * Installs the service of the tunnel `access` needs. One that needs the server's port is started by
 * the server alone, once it holds the port, and never at sign-in.
 */
export const installTunnel = (
  services: Services,
  layout: Layout,
  access: Access,
  command: string[],
): Promise<void> =>
  services.install({
    part: "tunnel",
    command,
    layout,
    autostart: !tunnelNeedsPort(layout, access),
  });

/**
 * Stops everything that sends visitors to the installation's port. The server opens it again at its
 * next start, once it holds the port.
 */
export async function closeWays(layout: Layout): Promise<void> {
  for (const { layout: home, state } of installedAt(layout)) {
    await releaseAccess(state.access);
    const services = servicesFor(state.service);
    if (
      services &&
      tunnelNeedsPort(home, state.access) &&
      (await services.status("tunnel", home)).installed
    )
      await services.stop("tunnel", home);
  }
}

/**
 * Stops the server for work that starts it again, with the ways to its port closed meanwhile. A
 * version without the record of {@link announceServer} would not open them again, so they stay.
 */
export async function stopServer(services: Services, layout: Layout): Promise<void> {
  if ((await listeningPort(layout.home)) !== null) await closeWays(layout);
  if ((await services.status("server", layout)).installed) await services.stop("server", layout);
}

/**
 * Restarts the server, by `definition` when one is given, with the ways to its port closed until it
 * listens again. A service manager's own restart would leave them open to whoever takes the port.
 */
export async function restartServer(
  services: Services,
  layout: Layout,
  definition?: ServiceSpec,
): Promise<void> {
  await stopServer(services, layout);
  if (definition) await services.install(definition);
  await services.start("server", layout);
}

/** Carries each connection made to `from` on to `to` until `signal` cuts them all. */
async function relay(
  from: { path: string } | { host: string; port: number },
  to: NetConnectOpts,
  signal: AbortSignal,
): Promise<AddressInfo | string | null> {
  signal.throwIfAborted();
  const open = new Set<Socket>();
  const server = createServer({ allowHalfOpen: true }, (visitor) => {
    const upstream = connect({ ...to, allowHalfOpen: true, noDelay: true });
    visitor.once("error", () => upstream.destroy());
    upstream.once("error", () => visitor.destroy());
    for (const socket of [visitor, upstream]) {
      open.add(socket);
      socket.once("close", () => open.delete(socket));
    }
    visitor.pipe(upstream).pipe(visitor);
  });
  signal.addEventListener(
    "abort",
    () => {
      server.close();
      for (const socket of open) socket.destroy();
    },
    { once: true },
  );
  server.listen(from);
  await once(server, "listening", { signal });
  // The process has its own reason to run; this listener ends with it.
  server.unref();
  return server.address();
}

/** Carries the installation's private socket to its server's port. */
async function openSocket(path: string, port: number, signal: AbortSignal): Promise<void> {
  rmSync(path, { force: true });
  await relay({ path }, { host: "127.0.0.1", port }, signal);
  chmodSync(path, 0o600);
}

/**
 * A loopback port that leads to the server for as long as this process holds it, for a program that
 * takes no socket. Where the server has no private socket it is the server's own port.
 */
export async function borrowedPort(
  layout: Layout,
  port: number,
  signal: AbortSignal,
): Promise<number> {
  const path = serverSocket(layout);
  if (!path) return port;
  const address = await relay({ host: "127.0.0.1", port: 0 }, { path }, signal);
  if (!address || typeof address === "string") throw new Error("No loopback port was given");
  return address.port;
}

/** Answers {@link listeningPort} for as long as this process runs. */
async function prove(signal: AbortSignal): Promise<Listening["proof"]> {
  const key = randomBytes(32).toString("hex");
  const server = createServer((asker) => {
    let line = "";
    asker.setTimeout(3_000, () => asker.destroy());
    asker.once("error", () => asker.destroy());
    asker.setEncoding("utf8").on("data", (chunk: string) => {
      line += chunk;
      if (line.length > 65) asker.destroy();
      else if (line.endsWith("\n")) asker.end(proofOf(key, line.slice(0, -1)));
    });
  });
  server.listen({ host: "127.0.0.1", port: 0, signal });
  await once(server, "listening", { signal });
  server.unref();
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No loopback port was given");
  return { port: address.port, key };
}

const RETRY_MS = 30_000;

interface Running {
  /** Ends when the server is about to leave its port. */
  signal: AbortSignal;
  log: Log;
}

/** Turns Tailscale's address on, again until it takes: at boot it may connect after the server. */
async function openTailscale(target: Installed, { signal, log }: Running): Promise<void> {
  const { access, port } = target.state;
  for (let told = false; !signal.aborted; await sleep(RETRY_MS, undefined, { ref: false })) {
    const served = await run("tailscale", tailscaleServe(port), { timeoutMs: 60_000 });
    // It may have taken after the server closed its ways.
    if (signal.aborted) return releaseAccess(access);
    if (served.ok) return;
    if (!told) log("tailscale serve failed; trying again until it works");
    told = true;
  }
}

async function openWay(target: Installed, running: Running): Promise<void> {
  const { layout, state } = target;
  const { signal } = running;
  if ((await waitForServer(layout, state.port, 5_000)) === null)
    throw new Error("the server does not answer for it");
  const socket = serverSocket(layout);
  if (socket) await openSocket(socket, state.port, signal);
  const { access } = state;
  if (access.kind === "tailscale") void openTailscale(target, running);
  const services = servicesFor(state.service);
  if (!services) return;
  const changed =
    access.kind === "cloudflare" &&
    writeTunnelConfig(layout, access.tunnelId, new URL(access.url).hostname, state.port);
  if (!tunnelNeedsPort(layout, access)) {
    if (changed) await services.restart("tunnel", layout);
    return;
  }
  // Defined again each time: an earlier version let this service start by itself.
  const bin = findCloudflared(layout);
  if (bin) {
    const kind = access.kind === "cloudflare" ? "config" : "token";
    await installTunnel(services, layout, access, connectorCommand(bin, layout, kind));
  }
  signal.throwIfAborted();
  await services.restart("tunnel", layout);
  if (signal.aborted) await services.stop("tunnel", layout);
}

/** {@link closeWays} in one call, for a process that leaves its port right after. */
function closeWaysNow(layout: Layout, log: Log): void {
  for (const { layout: home, state } of installedAt(layout, log)) {
    if (state.access.kind === "tailscale")
      spawnSync("tailscale", TAILSCALE_OFF, { stdio: "ignore", timeout: 5_000 });
    if (tunnelNeedsPort(home, state.access)) stopTunnelNow(state.service, home);
  }
}

/**
 * Proves for {@link waitForServer} that this process holds the installation's port, and opens the
 * ways to it: call it once the server listens. Everything it opened closes at the signal that stops
 * the server, before the port is free, or when the process ends; the returned call closes it too.
 */
export async function announceServer(layout: Layout, port: number, log: Log): Promise<() => void> {
  const record = listeningFile(layout.home);
  const leaving = new AbortController();
  const { signal } = leaving;
  const end = () => {
    if (signal.aborted) return;
    leaving.abort();
    rmSync(record, { force: true });
    try {
      closeWaysNow(layout, log);
    } catch (error) {
      log(`Remote access did not close: ${words(error)}`);
    }
  };
  // Ahead of the server's own handler, which frees the port.
  for (const stop of ["SIGTERM", "SIGINT"] as const) process.prependOnceListener(stop, end);
  process.once("exit", end);
  const proof = await prove(signal);
  writeAtomic(record, `${JSON.stringify({ port, proof } satisfies Listening)}\n`, 0o600);
  for (const target of installedAt(layout, log)) {
    try {
      signal.throwIfAborted();
      await openWay(target, { signal, log });
    } catch (error) {
      if (signal.aborted) break;
      log(`A way to reach ${target.layout.home} did not open: ${words(error)}`);
    }
  }
  return end;
}

/** Closes the ways to a port this process does not hold, unless the installation's server does. */
export async function abandonServer(layout: Layout): Promise<void> {
  if ((await listeningPort(layout.home)) === null) await closeWays(layout);
}
