import { existsSync, readFileSync, statfsSync } from "node:fs";
import { createServer } from "node:net";
import { arch, freemem, homedir, hostname, platform, totalmem, userInfo } from "node:os";

import { run, which } from "../run";

/** The lowest Node the server runs on (the root manifest's `engines.node`). */
export const MIN_NODE = "24.15.0";

/** Compares dotted version numbers; a missing part counts as 0. */
export function compareVersions(a: string, b: string): number {
  const parts = (value: string) =>
    value
      .replace(/^v/, "")
      .split(/[.+-]/)
      .slice(0, 3)
      .map((part) => Number.parseInt(part, 10) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i += 1) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

export type ServiceManager = "systemd" | "launchd" | "schtasks" | "none";

export interface SystemReport {
  os: NodeJS.Platform;
  /** The distribution or system name a person recognises: "Ubuntu 24.04", "macOS 15.2". */
  osName: string;
  arch: string;
  hostname: string;
  user: string;
  root: boolean;
  /** Inside a container (Docker, Podman), where no user service survives a restart. */
  container: boolean;
  wsl: boolean;
  memoryMb: { total: number; free: number };
  diskFreeMb: number | null;
  service: {
    manager: ServiceManager;
    /** Linux: user services keep running after the person logs out (`loginctl enable-linger`). */
    linger: boolean | null;
  };
  tools: Record<
    "git" | "curl" | "docker" | "cloudflared" | "tailscale" | "caddy" | "npm",
    string | null
  >;
}

function osName(): string {
  if (process.platform === "linux") {
    try {
      const release = readFileSync("/etc/os-release", "utf8");
      const pretty = /^PRETTY_NAME="?([^"\n]+)"?/m.exec(release)?.[1];
      if (pretty) return pretty;
    } catch {
      // No os-release: fall through to the kernel's name.
    }
    return "Linux";
  }
  if (process.platform === "darwin") return "macOS";
  if (process.platform === "win32") return "Windows";
  return process.platform;
}

/** Whether this process runs in a container (Docker, Podman, containerd, Kubernetes). */
export const inContainer = () =>
  existsSync("/.dockerenv") ||
  existsSync("/run/.containerenv") ||
  (() => {
    try {
      return /docker|containerd|kubepods|libpod/.test(readFileSync("/proc/1/cgroup", "utf8"));
    } catch {
      return false;
    }
  })();

const inWsl = () => {
  if (process.platform !== "linux") return false;
  try {
    return /microsoft/i.test(readFileSync("/proc/version", "utf8"));
  } catch {
    return false;
  }
};

async function serviceManager(container: boolean): Promise<SystemReport["service"]> {
  if (process.platform === "darwin") return { manager: "launchd", linger: null };
  if (process.platform === "win32") return { manager: "schtasks", linger: null };
  if (process.platform !== "linux" || container) return { manager: "none", linger: null };
  const user = await run("systemctl", ["--user", "show-environment"], { timeoutMs: 10_000 });
  if (!user.ok) return { manager: "none", linger: null };
  const linger = await run(
    "loginctl",
    ["show-user", userInfo().username, "-p", "Linger", "--value"],
    {
      timeoutMs: 10_000,
    },
  );
  return { manager: "systemd", linger: linger.ok ? linger.stdout.trim() === "yes" : null };
}

function diskFree(path: string): number | null {
  try {
    const stats = statfsSync(path);
    return Math.round((stats.bavail * stats.bsize) / 1024 / 1024);
  } catch {
    return null;
  }
}

export async function detectSystem(): Promise<SystemReport> {
  const container = inContainer();
  return {
    os: platform(),
    osName: process.platform === "darwin" ? await macName() : osName(),
    arch: arch(),
    hostname: hostname(),
    user: userInfo().username,
    root: typeof process.getuid === "function" && process.getuid() === 0,
    container,
    wsl: inWsl(),
    memoryMb: {
      total: Math.round(totalmem() / 1024 / 1024),
      free: Math.round(freemem() / 1024 / 1024),
    },
    diskFreeMb: diskFree(homedir()),
    service: await serviceManager(container),
    tools: {
      git: which("git"),
      curl: which("curl"),
      docker: which("docker"),
      cloudflared: which("cloudflared"),
      tailscale: which("tailscale"),
      caddy: which("caddy"),
      npm: which("npm"),
    },
  };
}

async function macName(): Promise<string> {
  const version = await run("sw_vers", ["-productVersion"], { timeoutMs: 5_000 });
  return version.ok ? `macOS ${version.stdout.trim()}` : "macOS";
}

/** Whether nothing listens on `port` at `host`: the installer's port must be free to take. */
export function portFree(port: number, host = "127.0.0.1"): Promise<boolean> {
  return new Promise((done) => {
    const server = createServer();
    server.once("error", () => done(false));
    server.listen({ port, host, exclusive: true }, () => server.close(() => done(true)));
  });
}

/**
 * The port an installation takes: the one it had while that is free or its own server holds it,
 * else the first free port from `preferred`. Another program on the old port, a development server
 * included, would keep the installation's server from starting.
 */
export async function installationPort(
  preferred: number,
  previous: number | undefined,
  holdsOwn: (port: number) => Promise<boolean>,
): Promise<number> {
  if (previous && ((await portFree(previous)) || (await holdsOwn(previous)))) return previous;
  return freePort(preferred);
}

/** The first free port from `preferred`, then upward from 5741 (above Novogent's development block). */
export async function freePort(preferred: number): Promise<number> {
  if (await portFree(preferred)) return preferred;
  for (let port = 5741; port < 5800; port += 1) if (await portFree(port)) return port;
  throw new Error("No free port between 5741 and 5799");
}
