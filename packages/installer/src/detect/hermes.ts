import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve, sep } from "node:path";

import {
  GATEWAY_CLIENT_PATH,
  HERMES_MIN_VERSION,
  hermesProcessEnv,
  parseVersionOutput,
} from "@novogent/hermes/install";
import { parse as parseYaml } from "yaml";

import { run, which } from "../run";
import type { HermesChoice } from "../state";
import { compareVersions } from "./system";

/** One `hermes` executable found on the machine. */
export interface HermesCandidate {
  bin: string;
  /**
   * Where it was found: `HERMES_BIN`, an earlier installation's record, `PATH`, the source
   * installer's launcher, Windows's folder, or the folder the person named.
   */
  source: "env" | "saved" | "path" | "launcher" | "checkout" | "windows" | "folder";
  version: string | null;
  channel: string | null;
  agentDir: string | null;
  method: string | null;
  python: string | null;
  /** Novogent loads Hermes's own gateway client from the checkout; without it Novogent cannot connect. */
  gatewayClient: boolean;
  /** At least `HERMES_MIN_VERSION`. */
  compatible: boolean;
  /** Why `hermes --version` failed, when it did. */
  error: string | null;
  /** The Hermes home it was asked under, which its own update runs under too. */
  home: string | null;
}

export interface HermesHomeReport {
  path: string;
  exists: boolean;
  /** Every profile is a Bot: `default` and each folder under `profiles/`. */
  profiles: string[];
  /** The main Bot's model as config.yaml names it. */
  model: { provider: string | null; name: string | null };
  gateway: { state: string | null; pid: number | null; alive: boolean; version: string | null };
  novogentPlugin: { linked: boolean; target: string | null; enabled: boolean };
  /** Bot Mode's marker in a profile: Novogent or Hermes's own app already manage these Bots. */
  botMode: boolean;
}

export interface HermesReport {
  candidates: HermesCandidate[];
  /** The candidate Novogent would use: compatible with a gateway client, else the first found. */
  best: HermesCandidate | null;
  minVersion: string;
  /** Hermes's desktop app, which brings its own Hermes the source installer does not manage. */
  desktopApp: string | null;
  /** A Hermes container running on this machine (the official image). */
  container: string | null;
  /** A Hermes home inside a running Linux system on Windows (WSL), when Windows itself has no Hermes. */
  wsl: string | null;
}

const defaultHermesHome = () =>
  process.platform === "win32"
    ? join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "hermes")
    : join(homedir(), ".hermes");

/**
 * The Hermes root `HERMES_HOME` names, or null when it is unset. A process running under a named
 * profile has `<root>/profiles/<name>` there; the root holds every agent, as Hermes reads it.
 */
export function hermesHomeRoot(env: NodeJS.ProcessEnv = process.env): string | null {
  if (!env.HERMES_HOME) return null;
  const home = resolve(env.HERMES_HOME);
  return basename(dirname(home)) === "profiles" ? dirname(dirname(home)) : home;
}

// `config.yaml` alone is a common name; Hermes keeps at least one of these beside it.
const HOME_MARKS = ["state.db", "SOUL.md", "sessions", "hermes-agent"];

/** Whether `path` is a folder Hermes keeps its agents in. */
export const isHermesHome = (path: string): boolean =>
  existsSync(join(path, "config.yaml")) && HOME_MARKS.some((mark) => existsSync(join(path, mark)));

/**
 * The Hermes home a person means by a folder: the folder itself, the home of the agent or of the
 * program kept there, or the `.hermes` in it. Null when it holds no Hermes.
 */
export function hermesHomeIn(folder: string): string | null {
  const picked = resolve(folder);
  const homes = [hermesHomeRoot({ HERMES_HOME: picked }) ?? picked, join(picked, ".hermes")];
  if (basename(picked) === "hermes-agent") homes.push(dirname(picked));
  return homes.find(isHermesHome) ?? null;
}

/** The `hermes` that Hermes's installer put in `home`, or null when that home has none of its own. */
export function programIn(home: string): string | null {
  const agent = join(home, "hermes-agent");
  const programs =
    process.platform === "win32"
      ? ["hermes.exe", "hermes.cmd"].flatMap((name) => [
          join(agent, ".hermes", "bin", name),
          join(home, "bin", name),
        ])
      : [join(agent, ".hermes", "bin", "hermes"), join(agent, "hermes")];
  return programs.find((program) => existsSync(program)) ?? null;
}

function candidatePaths(
  env: NodeJS.ProcessEnv,
  saved: string | undefined,
): Array<Pick<HermesCandidate, "bin" | "source">> {
  const found: Array<Pick<HermesCandidate, "bin" | "source">> = [];
  const add = (bin: string | null | undefined, source: HermesCandidate["source"]) => {
    if (bin && existsSync(bin)) found.push({ bin, source });
  };
  add(env.HERMES_BIN, "env");
  add(saved, "saved");
  add(which("hermes"), "path");
  add(which("hermes-canary"), "path");
  add(join(homedir(), ".local", "bin", "hermes"), "launcher");
  // Hermes's installer puts its checkout in the home it installs for.
  const root = hermesHomeRoot(env);
  if (root) add(programIn(root), "checkout");
  add(join(homedir(), ".hermes", "hermes-agent", "hermes"), "checkout");
  if (process.platform === "win32") {
    const base = join(env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "hermes", "bin");
    add(join(base, "hermes.exe"), "windows");
    add(join(base, "hermes.cmd"), "windows");
  }
  const seen = new Set<string>();
  return found.filter(({ bin }) => {
    let key = bin;
    try {
      key = realpathSync(bin);
    } catch {
      // A dangling link is still worth reporting under its own name.
    }
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The Hermes home an install was made for, when it sits where Hermes's installer puts it
 * (`<home>/hermes-agent`): its launcher finds its tools only under that home, so a Hermes installed
 * for another home than `HERMES_HOME` names runs only when asked under its own.
 */
export function installHome(bin: string): string | null {
  let real: string;
  try {
    real = realpathSync(bin);
  } catch {
    return null;
  }
  const parts = real.split(sep);
  const at = parts.lastIndexOf("hermes-agent");
  if (at < 1) return null;
  const home = parts.slice(0, at).join(sep) || sep;
  return existsSync(join(home, "config.yaml")) ? home : null;
}

/** What the `hermes` at `path` can do, asked under the home it was installed for, else `envRoot`. */
export async function probe(
  path: Pick<HermesCandidate, "bin" | "source">,
  envRoot: string | null,
): Promise<HermesCandidate> {
  const home = installHome(path.bin) ?? envRoot;
  const result = await run(path.bin, ["--version"], {
    env: hermesProcessEnv({ home: home ?? undefined }),
    timeoutMs: 30_000,
  });
  const info = parseVersionOutput(result.stdout);
  const agentDir = info.agentDir ?? null;
  const gatewayClient = agentDir ? existsSync(join(agentDir, GATEWAY_CLIENT_PATH)) : false;
  const version = info.version ?? null;
  return {
    ...path,
    version,
    channel: info.channel ?? null,
    agentDir,
    method: info.method ?? null,
    python: info.python ?? null,
    gatewayClient,
    compatible: version !== null && compareVersions(version, HERMES_MIN_VERSION) >= 0,
    error: result.ok
      ? null
      : (result.stderr || result.stdout).trim().split("\n").at(-1) || "failed",
    home,
  };
}

/** The version an installation's Hermes is at now; null when it does not run. */
export async function hermesVersion(
  choice: Pick<HermesChoice, "bin" | "home" | "lockDir">,
): Promise<string | null> {
  const result = await run(choice.bin, ["--version"], {
    env: hermesProcessEnv({ home: choice.home ?? undefined, lockDir: choice.lockDir ?? undefined }),
    timeoutMs: 30_000,
  });
  return parseVersionOutput(result.stdout).version ?? null;
}

const isAlive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

function readYaml(file: string): Record<string, unknown> {
  try {
    const parsed: unknown = parseYaml(readFileSync(file, "utf8"));
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

/** Reads a Hermes home from its files only: it starts no Hermes process and changes nothing. */
export function inspectHome(path: string): HermesHomeReport {
  const report: HermesHomeReport = {
    path,
    exists: existsSync(path),
    profiles: [],
    model: { provider: null, name: null },
    gateway: { state: null, pid: null, alive: false, version: null },
    novogentPlugin: { linked: false, target: null, enabled: false },
    botMode: false,
  };
  if (!report.exists) return report;

  const config = readYaml(join(path, "config.yaml"));
  if (existsSync(join(path, "config.yaml"))) report.profiles.push("default");
  const profilesDir = join(path, "profiles");
  if (existsSync(profilesDir))
    for (const name of readdirSync(profilesDir).sort())
      // Hermes keeps removed profiles in dot folders (`.deleted`); they are no Bot.
      if (!name.startsWith(".") && statSync(join(profilesDir, name)).isDirectory())
        report.profiles.push(name);

  const model = (config.model ?? {}) as Record<string, unknown>;
  report.model = { provider: text(model.provider), name: text(model.default) };

  try {
    const state = JSON.parse(readFileSync(join(path, "gateway_state.json"), "utf8")) as Record<
      string,
      unknown
    >;
    const pid = typeof state.pid === "number" ? state.pid : null;
    report.gateway = {
      state: text(state.gateway_state),
      pid,
      alive: pid !== null && isAlive(pid),
      version: text(state.code_version),
    };
  } catch {
    // No gateway has run on this home yet.
  }

  const link = join(path, "plugins", "novogent");
  if (existsSync(link)) {
    report.novogentPlugin.linked = true;
    try {
      report.novogentPlugin.target = realpathSync(link);
    } catch {
      report.novogentPlugin.target = null;
    }
  }
  const plugins = (config.plugins ?? {}) as Record<string, unknown>;
  report.novogentPlugin.enabled =
    Array.isArray(plugins.enabled) && plugins.enabled.includes("novogent");

  report.botMode = report.profiles.some((profile) => {
    const folder = profile === "default" ? path : join(profilesDir, profile);
    try {
      return readFileSync(join(folder, "profile.yaml"), "utf8").includes("hermes-bots");
    } catch {
      return false;
    }
  });
  return report;
}

async function runningContainer(): Promise<string | null> {
  if (!which("docker")) return null;
  const result = await run(
    "docker",
    ["ps", "--filter", "ancestor=nousresearch/hermes-agent", "--format", "{{.Names}}"],
    { timeoutMs: 10_000 },
  );
  return result.ok ? (result.stdout.trim().split("\n").find(Boolean) ?? null) : null;
}

function desktopApp(): string | null {
  const paths =
    process.platform === "darwin"
      ? ["/Applications/Hermes Agent.app", join(homedir(), "Applications", "Hermes Agent.app")]
      : process.platform === "linux"
        ? [join(homedir(), ".local", "share", "hermes", "bundles")]
        : [];
  return paths.find((path) => existsSync(path)) ?? null;
}

const foldersIn = (path: string): string[] => {
  try {
    return readdirSync(path).map((name) => join(path, name));
  } catch {
    return [];
  }
};

/** Looks only into Linux systems that already run: opening the files of a stopped one starts it. */
async function hermesInWsl(): Promise<string | null> {
  if (process.platform !== "win32") return null;
  const result = await run("wsl.exe", ["--list", "--running", "--quiet"], {
    env: { ...process.env, WSL_UTF8: "1" },
    timeoutMs: 10_000,
  });
  if (!result.ok) return null;
  // An older WSL ignores WSL_UTF8 and answers in UTF-16, which reads here as text with NULs.
  const systems = result.stdout.replaceAll("\0", "").split(/\r?\n/);
  for (const system of systems.map((name) => name.trim()).filter(Boolean)) {
    const root = `\\\\wsl.localhost\\${system}`;
    const people = [join(root, "root"), ...foldersIn(join(root, "home"))];
    const home = people.map((person) => join(person, ".hermes")).find(isHermesHome);
    if (home) return home;
  }
  return null;
}

/**
 * Every Hermes on this machine, what each can do for Novogent, and the one to use. `saved` is the
 * program an installation already runs on, which can sit in a folder nothing else leads to.
 */
export async function detectHermes(
  env: NodeJS.ProcessEnv = process.env,
  saved?: string,
): Promise<HermesReport> {
  const probed = await Promise.all(
    candidatePaths(env, saved).map((path) => probe(path, hermesHomeRoot(env))),
  );
  // A launcher script and the checkout it starts are one install: the first found (PATH) stays.
  const installs = new Set<string>();
  const candidates = probed.filter(({ agentDir }) => {
    if (!agentDir) return true;
    if (installs.has(agentDir)) return false;
    installs.add(agentDir);
    return true;
  });
  const usable = candidates.find((candidate) => candidate.compatible && candidate.gatewayClient);
  return {
    candidates,
    best: usable ?? candidates.find((candidate) => candidate.version !== null) ?? null,
    minVersion: HERMES_MIN_VERSION,
    desktopApp: desktopApp(),
    container: await runningContainer(),
    wsl: candidates.length === 0 ? await hermesInWsl() : null,
  };
}

export { defaultHermesHome };
