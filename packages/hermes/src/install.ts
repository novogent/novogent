import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Hermes ships its own Node gateway client; Novogent loads it from the installed Hermes. */
export const GATEWAY_CLIENT_PATH = "apps/shared/src/node/gateway-client.ts";
export const REQUEST_CHANNEL_PATH = "apps/shared/src/json-rpc-channel.ts";

export interface HermesInstall {
  /** The `hermes` executable. */
  bin: string;
  /** The Hermes Agent checkout that holds `apps/shared`. */
  agentDir: string;
  /** HERMES_HOME for every Hermes process Novogent starts; undefined keeps Hermes' default. */
  home?: string;
  /**
   * HERMES_GATEWAY_LOCK_DIR for every Hermes process Novogent starts. Hermes keeps one machine-wide
   * registry per OS user; the development Hermes gets its own, so its API host never registers as
   * the machine's Hermes and a later `hermes dashboard` on the same account never attaches to it.
   */
  lockDir?: string;
  /** Version reported by `hermes --version`, when it could be read. */
  version?: string;
}

export interface HermesEnv {
  HERMES_BIN?: string;
  HERMES_AGENT_DIR?: string;
  HERMES_HOME?: string;
  HERMES_GATEWAY_LOCK_DIR?: string;
}

/**
 * The oldest Hermes this Novogent works with. The installer refuses an older one and offers Hermes's
 * own update, and Novogent's update runs that update before it switches.
 */
export const HERMES_MIN_VERSION = "1.0.8";

/**
 * The newest Hermes this Novogent was tested with: `pnpm hermes:contract` fails on any other until
 * its calls (`compatibility.ts`) and its settings are reviewed, since a setting a newer Hermes adds is
 * open to `hermesSettings.set` until a rule guards it. Novogent offers no newer Hermes as an ordinary
 * update, and checks one it finds installed.
 */
export const HERMES_TESTED_VERSION = "1.1.0";

/**
 * Where a computer without Hermes gets the tested version: the commit its release tag names, which
 * must be on Hermes's `main`, and the SHA-256 of that commit's two install scripts. They change with
 * `HERMES_TESTED_VERSION`; `pnpm hermes:contract` compares them with the installed checkout.
 */
export const HERMES_TESTED_INSTALL = {
  commit: "064c0c9df2d1df27a813b5978bcd11fd757dcb2d",
  sha256: {
    "install.sh": "4ce214a9ab9b862c1c950f2fa7fc5cb7d8da4e62fae82e3f775e82ce8ed0265c",
    "install.ps1": "7fb084a41f4cae4cbe215204815178b5ebac12482643c7105d1bc43c1439bcec",
  },
} as const;

/** What `hermes --version` reports about an installation. */
export interface HermesVersionInfo {
  version?: string;
  /** The release channel: `stable`, `canary`, `main`. */
  channel?: string;
  agentDir?: string;
  /** How Hermes was installed: `git` (the source installer), a bundle, Docker, Nix. */
  method?: string;
  python?: string;
}

/** Reads the lines of `hermes --version` that name the version, channel, checkout and method. */
export function parseVersionOutput(stdout: string): HermesVersionInfo {
  const info: HermesVersionInfo = {};
  const head = /Hermes Agent v(\S+)(?:\s+\([^)]*\))?(?:\s+·\s+(\S+))?/.exec(stdout);
  if (head?.[1]) info.version = head[1];
  if (head?.[2]) info.channel = head[2];
  const field = (label: string) => new RegExp(`${label}:\\s*(.+)`).exec(stdout)?.[1]?.trim();
  const agentDir = field("Install directory");
  const method = field("Install method");
  const python = field("Python");
  if (agentDir) info.agentDir = agentDir;
  if (method) info.method = method;
  if (python) info.python = python;
  return info;
}

export class HermesNotFoundError extends Error {
  override name = "HermesNotFoundError";
}

// A Hermes child gets only what a process needs to run plus Hermes's own settings. The server's
// environment also holds Novogent's secrets (the auth secret, the database URL), and a gateway started
// from here passes its environment on to the tools a Bot runs. Hermes keeps its own credentials in its
// home, so nothing else needs to cross.
const INHERITED = new Set([
  "PATH",
  "HOME",
  "USER",
  "LOGNAME",
  "SHELL",
  "LANG",
  "LANGUAGE",
  "TZ",
  "TERM",
  "TMPDIR",
  "TMP",
  "TEMP",
  "SSL_CERT_FILE",
  "SSL_CERT_DIR",
  "REQUESTS_CA_BUNDLE",
  "NODE_EXTRA_CA_CERTS",
  "NODE_USE_SYSTEM_CA",
  "HTTP_PROXY",
  "HTTPS_PROXY",
  "NO_PROXY",
  "http_proxy",
  "https_proxy",
  "no_proxy",
  "SystemRoot",
  "SYSTEMROOT",
  "WINDIR",
  "COMSPEC",
  "PATHEXT",
  "APPDATA",
  "LOCALAPPDATA",
  "USERPROFILE",
  "PROGRAMDATA",
]);
const INHERITED_PREFIXES = ["LC_", "XDG_", "HERMES_"];

/** The Hermes root every profile lives under: the configured home, else Hermes's own default. */
export const hermesRoot = (install: Pick<HermesInstall, "home">): string =>
  install.home ?? join(homedir(), ".hermes");

/** Where Hermes keeps a profile: the root itself for the main profile, a folder of its own else. */
export const profileFolder = (install: Pick<HermesInstall, "home">, profile: string): string =>
  profile === "default" ? hermesRoot(install) : join(hermesRoot(install), "profiles", profile);

/** Environment for a child `hermes` process: an allowlist of the inherited one, with the configured home and lock directory. */
export function hermesProcessEnv(
  install: Pick<HermesInstall, "home" | "lockDir">,
  base: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(base)) {
    if (value === undefined) continue;
    if (INHERITED.has(key) || INHERITED_PREFIXES.some((prefix) => key.startsWith(prefix))) {
      env[key] = value;
    }
  }
  // Names the one dashboard action Hermes spawned a process for; a child that inherits it reads as
  // that action, and `hermes import` then refuses to run without the action's record.
  delete env.HERMES_ACTION_ID;
  if (install.home) env.HERMES_HOME = install.home;
  if (install.lockDir) env.HERMES_GATEWAY_LOCK_DIR = install.lockDir;
  return env;
}

/** Finds the Hermes executable and checkout from env vars, then `hermes --version`, then the default path. */
export async function resolveHermesInstall(env: HermesEnv = process.env): Promise<HermesInstall> {
  const bin = env.HERMES_BIN || "hermes";
  const home = env.HERMES_HOME || undefined;
  const lockDir = env.HERMES_GATEWAY_LOCK_DIR || undefined;
  let agentDir = env.HERMES_AGENT_DIR || undefined;
  let version: string | undefined;

  try {
    const { stdout } = await run(bin, ["--version"], {
      env: hermesProcessEnv({ home, lockDir }),
      timeout: 30_000,
    });
    const info = parseVersionOutput(stdout);
    version = info.version;
    agentDir ??= info.agentDir;
  } catch (error) {
    throw new HermesNotFoundError(`Could not run "${bin} --version". Is Hermes installed?`, {
      cause: error,
    });
  }

  agentDir ??= join(homedir(), ".hermes", "hermes-agent");
  const clientPath = join(agentDir, GATEWAY_CLIENT_PATH);
  if (!existsSync(clientPath)) {
    throw new HermesNotFoundError(`Hermes' gateway client was not found at ${clientPath}`);
  }
  return { bin, agentDir, home, version, ...(lockDir ? { lockDir } : {}) };
}
