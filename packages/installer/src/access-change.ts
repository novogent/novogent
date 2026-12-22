import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  planAccess,
  releaseAccess,
  type AccessChoice,
  type AccessPlan,
  type AccessRun,
} from "./access";
import { detectTailscale, lanAddresses, type TailscaleReport } from "./detect/network";
import { listeningPort } from "./finish";
import { layoutOf, serverSocket, serviceHome, type Layout } from "./layout";
import { installTunnel, tunnelNeedsPort } from "./listening";
import { trustedOrigins, writeAccessEnv } from "./server-env";
import { readInstallation, writeState, type Access, type InstallState } from "./state";
import { originCert } from "./steps/cloudflare";
import { servicesFor } from "./steps/service";
import { workspaceAddress } from "./workspaces";

export { serviceHome } from "./layout";

// The server's side of changing how people reach an installation (Settings, Remote access): the
// same steps as `novogent connect`, with the answers from the app's form instead of questions.

export {
  AccessError,
  type AccessChoice,
  type AccessKind,
  type AccessPlan,
  type AccessProblem,
  type AccessStep,
} from "./access";
export { loginWithLink } from "./steps/cloudflare";
export type { Access } from "./state";

const hasConnector = (access: Access) =>
  access.kind === "cloudflare" || access.kind === "cloudflare-token";

/**
 * Makes `plan` the installation's way of access: the server's settings, the installer's record and
 * the tunnel's service, which starts now unless it needs the port of a server that is down. The
 * server takes the change at its next start.
 */
export async function commitAccess(
  layout: Layout,
  state: InstallState,
  plan: AccessPlan,
): Promise<InstallState> {
  const next: InstallState = { ...state, access: plan.access, updatedAt: new Date().toISOString() };
  writeAccessEnv(layout, plan);
  writeState(layout, next);
  const services = servicesFor(state.service);
  if (services) {
    if (plan.connector) {
      await installTunnel(services, layout, plan.access, plan.connector);
      if (
        !tunnelNeedsPort(layout, plan.access) ||
        (await listeningPort(serviceHome(layout.home))) !== null
      )
        await services.restart("tunnel", layout);
    } else if (hasConnector(state.access)) await services.uninstall("tunnel", layout);
  }
  if (state.access.kind !== plan.access.kind) await releaseAccess(state.access);
  return next;
}

/** How people reach an installation now, and what this machine has for the other ways. */
export interface AccessOverview {
  access: Access;
  /** The address people open. */
  url: string;
  port: number;
  /** The Unix socket a tunnel reaches the server through; null where it uses the port. */
  socket: string | null;
  /** A service runs the server, so it restarts with a change by itself. */
  restarts: boolean;
  /** The address the local network would open, or null when the machine has none. */
  lan: string | null;
  tailscale: TailscaleReport;
  /** This machine signed in to Cloudflare once (`cloudflared tunnel login`). */
  cloudflareSignedIn: boolean;
}

/** The installation at `home`, or null where none is installed (a container, development). */
export async function readAccess(home: string): Promise<AccessOverview | null> {
  const layout = layoutOf(home);
  const state = readInstallation(layout);
  if (!state) return null;
  const lan = lanAddresses()[0];
  return {
    access: state.access,
    url: workspaceAddress(layout, state),
    port: state.port,
    socket: serverSocket(layout),
    restarts: servicesFor(state.service) !== null,
    lan: lan ? `http://${lan.address}:${state.port}` : null,
    tailscale: await detectTailscale(),
    cloudflareSignedIn: existsSync(originCert()),
  };
}

/**
 * Sets up `choice` for the installation at `home` and makes it its way of access; nothing changes
 * when a step fails or `signal` ends the change first. Says every address the server answers at
 * after it, and whether the server restarts by itself.
 */
export async function changeAccess(
  home: string,
  choice: AccessChoice,
  run: Pick<AccessRun, "signIn" | "step">,
  signal?: AbortSignal,
): Promise<{ plan: AccessPlan; addresses: string[]; restarts: boolean }> {
  const layout = layoutOf(home);
  const state = readInstallation(layout);
  if (!state) throw new Error(`No Novogent is installed at ${home}`);
  const plan = await planAccess(choice, { ...run, layout, port: state.port });
  signal?.throwIfAborted();
  await commitAccess(layout, state, plan);
  const others =
    serviceHome(home) === home
      ? trustedOrigins(plan.trusted.join(","), plan.url, state.port).split(",").filter(Boolean)
      : plan.trusted;
  return {
    plan,
    addresses: [plan.url, ...others],
    restarts: servicesFor(state.service) !== null,
  };
}

/**
 * Restarts the installation's server from a process of its own, which `novogent restart` runs
 * apart from the server: the service manager stops the server that asked, so it cannot wait.
 * Settles once that process started.
 */
export function restartLater(home: string): Promise<void> {
  const layout = layoutOf(serviceHome(home));
  return new Promise((started, failed) => {
    const child = spawn(
      process.execPath,
      [join(layout.current, "bin", "novogent.mjs"), "restart", "--home", layout.home],
      { detached: true, stdio: "ignore", windowsHide: true },
    );
    child.once("error", failed);
    child.once("spawn", () => {
      child.unref();
      started();
    });
  });
}
