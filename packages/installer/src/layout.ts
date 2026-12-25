import { existsSync, lstatSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { workspaceIdSchema } from "./workspace-schemas";

/** Where one installation keeps everything of its own on the machine. */
export interface Layout {
  role: "company" | "companion";
  /** `NOVOGENT_HOME`: `~/.novogent`, `%LOCALAPPDATA%\Novogent` on Windows. */
  home: string;
  /** The installer's record of the choices it made (`install.json`). */
  state: string;
  /** Settings the server reads at every start (`novogent.env`), owner-only. */
  env: string;
  /** The auth secret, generated on first start, owner-only. */
  secret: string;
  /** The code the first account's sign-up needs (`NOVOGENT_OWNER_CODE`), owner-only. */
  ownerCode: string;
  /** Installed versions, one npm prefix each. */
  versions: string;
  /** A link to the version that runs, so a service definition never names a version. */
  current: string;
  /** The server's SQLite database. */
  database: string;
  /** Novogent's own Hermes home, when the installation keeps one apart from the person's. */
  hermesHome: string;
  /** That Hermes home's machine registry (`HERMES_GATEWAY_LOCK_DIR`). */
  hermesLocks: string;
  /** Tools the installer downloads (cloudflared) and the launcher services start Node through. */
  bin: string;
  /** The launcher the services run: it starts the Node the installation settled on. */
  node: string;
  /** The tunnel's settings and credentials. */
  tunnel: string;
  /** Service output where the system keeps no journal (launchd, Windows). */
  logs: string;
}

export function defaultHome(env: NodeJS.ProcessEnv = process.env): string {
  if (env.NOVOGENT_HOME) return resolve(env.NOVOGENT_HOME);
  if (process.platform === "win32")
    return join(env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Novogent");
  return join(homedir(), ".novogent");
}

/** Resolve aliases even when the installer has yet to create the last few directories. */
export function physicalPath(path: string): string {
  let folder = resolve(path);
  const missing: string[] = [];
  while (!lstatSync(folder, { throwIfNoEntry: false })) {
    const parent = dirname(folder);
    if (folder === parent) throw new Error("Installation root is unavailable");
    missing.unshift(basename(folder));
    folder = parent;
  }
  return join(realpathSync(folder), ...missing);
}

/** A company install, workspace or another companion cannot occupy a companion's tree. */
export function assertCompanyPath(path: string): void {
  for (let folder = physicalPath(path); folder !== dirname(folder); folder = dirname(folder)) {
    if (basename(dirname(folder)) === "companions" && basename(folder).startsWith("hermes-"))
      throw new Error("Folder reserved for a Hermes companion");
  }
}

/** Only generated workspace directories share the installation's code and service. */
export function serviceHome(home: string): string {
  const parent = dirname(home);
  return basename(parent) === "workspaces" &&
    workspaceIdSchema.safeParse(basename(home)).success &&
    existsSync(join(dirname(parent), "workspaces.json"))
    ? dirname(parent)
    : home;
}

export function layoutOf(home: string, role: Layout["role"] = "company"): Layout {
  if (role === "company") assertCompanyPath(home);
  const service = role === "company" ? serviceHome(home) : home;
  return {
    role,
    home,
    state: join(home, "install.json"),
    env: join(home, "novogent.env"),
    secret: join(home, "secret"),
    ownerCode: join(home, "owner-code"),
    versions: join(home, "versions"),
    current: join(service, "current"),
    database: join(home, "data", "novogent.db"),
    hermesHome: join(home, "hermes"),
    hermesLocks: join(home, "hermes-locks"),
    bin: join(home, "bin"),
    node: join(home, "bin", process.platform === "win32" ? "node.cmd" : "node"),
    tunnel: join(home, "tunnel"),
    logs: join(home, "logs"),
  };
}

/**
 * The port a new installation takes when it is free: development's 5731 one hundred higher, so a
 * Novogent installed on a developer's machine never holds a development port.
 */
export const DEFAULT_PORT = 5831;

/**
 * The loopback port an installation's Hermes webhook listener takes: four above its server (5835
 * beside 5831, as development's 5735 beside 5731), so two installations on one machine never share one.
 */
export const hookPortFor = (port: number): number => port + 4;

/** The workspace folder a new installation offers: `~/Novogent`. */
export const defaultWorkspace = (): string => join(homedir(), "Novogent");

/** macOS allows 104 bytes for a socket's path and Linux 108, the closing zero included. */
const SOCKET_PATH_MAX = 103;

/**
 * The Unix socket a tunnel reaches this installation's server through. It stands in the owner's
 * private folder, so no other account can answer on it while the server is down, as one could on
 * the port. Null where the tunnel must use the port: Windows, or a home with a longer path.
 */
export function serverSocket(layout: Layout): string | null {
  const path = join(layout.home, "server.sock");
  return process.platform === "win32" || Buffer.byteLength(path) > SOCKET_PATH_MAX ? null : path;
}

/**
 * The `novogent` package the running command belongs to, from its own `bin/novogent.mjs`; what an
 * image runs, where no `current` link names a version. Null when another program runs this code.
 */
export function runningPackage(program = process.argv[1]): string | null {
  try {
    const root = dirname(dirname(realpathSync(program ?? "")));
    return existsSync(join(root, "bin", "novogent.mjs")) ? root : null;
  } catch {
    return null;
  }
}

/** The package this installation runs: its `current` version, else the running program's own. */
export const packageOf = (layout: Layout): string =>
  existsSync(layout.current) ? layout.current : (runningPackage() ?? layout.current);

/** The parts of a `novogent` package the server and Hermes read. */
export function packageParts(root: string) {
  return {
    root,
    bin: join(root, "bin", "novogent.mjs"),
    server: join(root, "server"),
    serverEntry: join(root, "server", "index.mjs"),
    web: join(root, "web"),
    plugin: join(root, "hermes-plugin"),
    migrations: join(root, "migrations"),
    templates: join(root, "templates"),
    phone: join(root, "phone"),
    manifest: join(root, "package.json"),
  };
}
