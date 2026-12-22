import { delimiter, resolve } from "node:path";

import type { AccessPlan } from "./access";
import type { Layout } from "./layout";
import { readEnvFile, writeEnvFile } from "./state";
import type { InstallState } from "./state";

/**
 * The `PATH` the server runs with: the Node's folder first, then the one the installer ran with,
 * because a service starts with a bare one and Hermes's tools (git, node, the browser) need the
 * person's. Folders of a running AppImage (`APPDIR`) go: they vanish when the app quits.
 */
export function servicePath(node: { folder: string }, env = process.env): string {
  const appDir = env.APPDIR ? resolve(env.APPDIR) : null;
  const folders = (env.PATH ?? "")
    .split(delimiter)
    .filter((folder) => folder && !(appDir && resolve(folder).startsWith(appDir)));
  return [...new Set([node.folder, ...folders])].join(delimiter);
}

/** The settings that say where the server finds Node and the company's Hermes. */
const hermesEnv = (state: InstallState) => ({
  PATH: servicePath(state.node),
  HERMES_BIN: state.hermes.bin,
  HERMES_AGENT_DIR: state.hermes.agentDir,
  HERMES_HOME: state.hermes.home ?? undefined,
  HERMES_GATEWAY_LOCK_DIR: state.hermes.lockDir ?? undefined,
});

/** Writes the settings `novogent serve` gives the server: the address, the network, the workspace and the company's Hermes. */
export function writeServerEnv(
  layout: Layout,
  state: InstallState,
  plan: Pick<AccessPlan, "host" | "url" | "trusted" | "proxyAddress">,
) {
  writeEnvFile(layout.env, {
    PORT: String(state.port),
    HOST: plan.host,
    TRUSTED_PROXIES: plan.proxyAddress,
    NOVOGENT_URL: plan.url,
    TRUSTED_ORIGINS: plan.trusted.join(","),
    NOVOGENT_WORKSPACE: state.workspace,
    ...hermesEnv(state),
  });
}

/**
 * Puts where the server finds Node and Hermes into its settings and keeps the rest; true when they
 * changed, so the server needs a restart to take them.
 */
export function writeHermesEnv(layout: Layout, state: InstallState): boolean {
  const current = readEnvFile(layout.env);
  const wanted = hermesEnv(state);
  const changed = Object.entries(wanted).some(([key, value]) => current[key] !== value);
  if (changed) writeEnvFile(layout.env, { ...current, ...wanted });
  return changed;
}

/** Adds the loopback addresses every installation answers at, beside the configured ones. */
export function trustedOrigins(configured: string | undefined, url: string, port: number): string {
  const origins = new Set(
    (configured ?? "")
      .split(",")
      .map((origin) => origin.trim().replace(/\/$/, ""))
      .filter(Boolean),
  );
  origins.add(`http://localhost:${port}`);
  origins.add(`http://127.0.0.1:${port}`);
  origins.delete(url);
  return [...origins].join(",");
}

/** Puts another way of access into the server's settings and keeps the rest of them as they are. */
export function writeAccessEnv(
  layout: Layout,
  plan: Pick<AccessPlan, "host" | "url" | "trusted" | "proxyAddress">,
) {
  writeEnvFile(layout.env, {
    ...readEnvFile(layout.env),
    HOST: plan.host,
    TRUSTED_PROXIES: plan.proxyAddress,
    NOVOGENT_URL: plan.url,
    TRUSTED_ORIGINS: plan.trusted.join(","),
  });
}

/** The access plan an installed state stands for, for commands that only restart or report. */
export function planOf(state: InstallState): Pick<AccessPlan, "url"> {
  const { access } = state;
  if (access.kind === "local") return { url: `http://localhost:${state.port}` };
  if (access.kind === "lan") return { url: access.address };
  return { url: access.url };
}
