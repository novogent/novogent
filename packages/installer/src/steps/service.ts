import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, userInfo } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import type { ServiceManager } from "../detect/system";
import type { Layout } from "../layout";
import { defaultHome } from "../layout";
import { run } from "../run";
import type { Ui } from "../ui";

/** The two long-running parts of an installation: the server, and the tunnel when it has one. */
export type Part = "server" | "tunnel";

export interface ServiceSpec {
  part: Part;
  /** The program and its arguments; the first is an absolute path. */
  command: string[];
  layout: Layout;
  workingDirectory?: string;
  /** False for a tunnel only the server starts: the service manager never does by itself. */
  autostart?: boolean;
}

export interface ServiceStatus {
  installed: boolean;
  running: boolean;
  detail: string;
}

export interface Services {
  readonly manager: ServiceManager;
  /** The definition this manager writes, for review and for tests. */
  render(spec: ServiceSpec): string;
  install(spec: ServiceSpec): Promise<void>;
  start(part: Part, layout: Layout): Promise<void>;
  stop(part: Part, layout: Layout): Promise<void>;
  restart(part: Part, layout: Layout): Promise<void>;
  status(part: Part, layout: Layout): Promise<ServiceStatus>;
  /** The last 200 lines of a part's output where the person follows them; `follow` keeps them coming. */
  logs(part: Part, layout: Layout, follow: boolean, attach: Ui["attach"]): Promise<number>;
  /** The last lines of a part's output, oldest first, for a page to show; none before it wrote any. */
  recent(part: Part, layout: Layout): Promise<string[]>;
  uninstall(part: Part, layout: Layout): Promise<void>;
}

/** The server's service: the installation's Node launcher running the current version's command. */
export const serverService = (layout: Layout): ServiceSpec => ({
  part: "server",
  command: [
    layout.node,
    join(layout.current, "bin", "novogent.mjs"),
    "serve",
    "--home",
    layout.home,
  ],
  layout,
});

/**
 * The service's name. The default home keeps the plain name; another home (a second installation
 * on one account) gets a suffix from its path, so two never share a service.
 */
export function serviceName(part: Part, layout: Layout): string {
  const base = part === "server" ? "novogent" : "novogent-tunnel";
  if (layout.role === "companion")
    return `${base}-companion-${createHash("sha256").update(layout.home).digest("hex").slice(0, 32)}`;
  if (layout.home === defaultHome({})) return base;
  return `${base}-${createHash("sha256").update(layout.home).digest("hex").slice(0, 6)}`;
}

async function must(command: string, args: string[]) {
  const result = await run(command, args, { timeoutMs: 60_000 });
  // launchctl fails some calls without a word; its exit code is then the only reason there is.
  const said = (result.stderr || result.stdout).trim() || `exit code ${result.code ?? "none"}`;
  if (!result.ok) throw new Error(`${command} ${args.join(" ")}: ${said}`);
  return result;
}

const quoteSystemd = (arg: string) =>
  /[\s"\\]/.test(arg) ? `"${arg.replace(/(["\\])/g, "\\$1")}"` : arg;

const systemdUnitDir = () =>
  join(process.env.XDG_CONFIG_HOME ?? join(homedir(), ".config"), "systemd", "user");

const systemd: Services = {
  manager: "systemd",
  render: ({ part, command, layout, workingDirectory = layout.home }) =>
    [
      "[Unit]",
      `Description=Novogent ${part === "server" ? "server" : "tunnel"} (${layout.home})`,
      "After=network-online.target",
      "Wants=network-online.target",
      "",
      "[Service]",
      "Type=simple",
      `ExecStart=${command.map(quoteSystemd).join(" ")}`,
      `WorkingDirectory=${quoteSystemd(workingDirectory)}`,
      "Restart=on-failure",
      "RestartSec=3",
      // A stop signals the server alone. Hermes's gateway, which the server's Hermes client starts
      // detached so that it outlives the client, keeps its turns through a restart or an update;
      // the server stops its own API host, and `novogent stop` stops the gateway through Hermes.
      "KillMode=process",
      "TimeoutStopSec=30",
      "",
      "[Install]",
      "WantedBy=default.target",
      "",
    ].join("\n"),
  async install(spec) {
    mkdirSync(systemdUnitDir(), { recursive: true });
    writeFileSync(
      join(systemdUnitDir(), `${serviceName(spec.part, spec.layout)}.service`),
      this.render(spec),
    );
    await must("systemctl", ["--user", "daemon-reload"]);
    await must("systemctl", [
      "--user",
      spec.autostart === false ? "disable" : "enable",
      `${serviceName(spec.part, spec.layout)}.service`,
    ]);
  },
  start: async (part, layout) =>
    void (await must("systemctl", ["--user", "start", `${serviceName(part, layout)}.service`])),
  stop: async (part, layout) =>
    void (await must("systemctl", ["--user", "stop", `${serviceName(part, layout)}.service`])),
  restart: async (part, layout) =>
    void (await must("systemctl", ["--user", "restart", `${serviceName(part, layout)}.service`])),
  async status(part, layout) {
    const unit = `${serviceName(part, layout)}.service`;
    const installed = existsSync(join(systemdUnitDir(), unit));
    const active = await run("systemctl", ["--user", "is-active", unit], { timeoutMs: 10_000 });
    const state = active.stdout.trim() || "unknown";
    return { installed, running: state === "active", detail: state };
  },
  logs: (part, layout, follow, attach) =>
    attach("journalctl", [
      "--user",
      "-u",
      `${serviceName(part, layout)}.service`,
      "-n",
      "200",
      "--no-pager",
      ...(follow ? ["-f"] : []),
    ]),
  async recent(part, layout) {
    const unit = `${serviceName(part, layout)}.service`;
    const args = [
      "--user",
      "-u",
      unit,
      "-n",
      String(RECENT_LINES),
      "--no-pager",
      "-o",
      "short-iso",
    ];
    const read = await run("journalctl", args, { timeoutMs: 10_000 });
    if (!read.ok) throw new Error(`journalctl: ${(read.stderr || read.stdout).trim()}`);
    return read.stdout.split("\n").filter((line) => line !== "" && !line.startsWith("-- "));
  },
  async uninstall(part, layout) {
    const unit = `${serviceName(part, layout)}.service`;
    await run("systemctl", ["--user", "disable", "--now", unit], { timeoutMs: 60_000 });
    rmSync(join(systemdUnitDir(), unit), { force: true });
    await run("systemctl", ["--user", "daemon-reload"], { timeoutMs: 60_000 });
  },
};

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const launchdLabel = (part: Part, layout: Layout) => `com.${serviceName(part, layout)}`;
const agentPlist = (part: Part, layout: Layout) =>
  join(homedir(), "Library", "LaunchAgents", `${launchdLabel(part, layout)}.plist`);
/** launchd loads every job in LaunchAgents at sign-in, and one kept here only when it is started. */
const heldPlist = (part: Part, layout: Layout) =>
  join(layout.tunnel, `${launchdLabel(part, layout)}.plist`);
const launchdPlist = (part: Part, layout: Layout) =>
  existsSync(heldPlist(part, layout)) ? heldPlist(part, layout) : agentPlist(part, layout);
const logFile = (part: Part, layout: Layout) => join(layout.logs, `${part}.log`);
const domain = () => `gui/${userInfo().uid}`;

/**
 * Unloads a part's job and waits until launchd no longer lists it: `bootout` can return while the
 * job is still going, and a start then finds it loaded and kickstarts a job on its way out.
 */
async function bootout(part: Part, layout: Layout) {
  const target = `${domain()}/${launchdLabel(part, layout)}`;
  await run("launchctl", ["bootout", target]);
  for (let tries = 0; tries < 40; tries += 1) {
    if (!(await run("launchctl", ["print", target])).ok) return;
    await sleep(250);
  }
}

const launchd: Services = {
  manager: "launchd",
  render: ({ part, command, layout, workingDirectory = layout.home }) =>
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
      '<plist version="1.0">',
      "<dict>",
      `  <key>Label</key><string>${launchdLabel(part, layout)}</string>`,
      "  <key>ProgramArguments</key>",
      "  <array>",
      ...command.map((arg) => `    <string>${escapeXml(arg)}</string>`),
      "  </array>",
      `  <key>WorkingDirectory</key><string>${escapeXml(workingDirectory)}</string>`,
      "  <key>RunAtLoad</key><true/>",
      "  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>",
      "  <key>ThrottleInterval</key><integer>5</integer>",
      `  <key>StandardOutPath</key><string>${escapeXml(logFile(part, layout))}</string>`,
      `  <key>StandardErrorPath</key><string>${escapeXml(logFile(part, layout))}</string>`,
      "</dict>",
      "</plist>",
      "",
    ].join("\n"),
  async install(spec) {
    const { part, layout } = spec;
    mkdirSync(join(homedir(), "Library", "LaunchAgents"), { recursive: true });
    mkdirSync(layout.logs, { recursive: true, mode: 0o700 });
    await bootout(part, layout);
    const places = [agentPlist(part, layout), heldPlist(part, layout)];
    const [file, other] = spec.autostart === false ? places.toReversed() : places;
    rmSync(other!, { force: true });
    writeFileSync(file!, this.render(spec));
  },
  start: async (part, layout) => {
    const loaded = await run("launchctl", ["print", `${domain()}/${launchdLabel(part, layout)}`]);
    if (!loaded.ok) await must("launchctl", ["bootstrap", domain(), launchdPlist(part, layout)]);
    else await must("launchctl", ["kickstart", `${domain()}/${launchdLabel(part, layout)}`]);
  },
  stop: async (part, layout) => {
    await bootout(part, layout);
  },
  restart: async (part, layout) => {
    const loaded = await run("launchctl", ["print", `${domain()}/${launchdLabel(part, layout)}`]);
    if (!loaded.ok) await must("launchctl", ["bootstrap", domain(), launchdPlist(part, layout)]);
    else await must("launchctl", ["kickstart", "-k", `${domain()}/${launchdLabel(part, layout)}`]);
  },
  async status(part, layout) {
    const installed = existsSync(launchdPlist(part, layout));
    const printed = await run("launchctl", ["print", `${domain()}/${launchdLabel(part, layout)}`]);
    const state =
      /state = (\S+)/.exec(printed.stdout)?.[1] ?? (printed.ok ? "loaded" : "not loaded");
    return { installed, running: state === "running", detail: state };
  },
  logs: (part, layout, follow, attach) => tailFile(logFile(part, layout), follow, attach),
  recent: async (part, layout) => lastLines(logFile(part, layout)),
  async uninstall(part, layout) {
    await bootout(part, layout);
    rmSync(launchdPlist(part, layout), { force: true });
  },
};

const taskName = (part: Part, layout: Layout) => `Novogent\\${serviceName(part, layout)}`;

// Task Scheduler starts the command at sign-in and keeps no output, so each part writes its own
// file: `serve --log` for the server, cloudflared's `--logfile` for the tunnel. Restart-on-failure
// needs the task's XML settings and is not set yet.
const withLogFile = ({ part, command, layout }: ServiceSpec) =>
  layout.role === "companion"
    ? command
    : part === "server"
      ? [...command, "--log", logFile(part, layout)]
      : [...command.slice(0, 2), "--logfile", logFile(part, layout), ...command.slice(2)];

const schtasks: Services = {
  manager: "schtasks",
  render: (spec) =>
    withLogFile(spec)
      .map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg))
      .join(" "),
  async install(spec) {
    mkdirSync(spec.layout.logs, { recursive: true, mode: 0o700 });
    await must("schtasks", [
      "/Create",
      "/TN",
      taskName(spec.part, spec.layout),
      "/TR",
      this.render(spec),
      "/SC",
      // Windows has no task without a time: one midnight that is past never comes.
      ...(spec.autostart === false ? ["ONCE", "/ST", "00:00"] : ["ONLOGON"]),
      "/RL",
      "LIMITED",
      "/F",
    ]);
  },
  start: async (part, layout) =>
    void (await must("schtasks", ["/Run", "/TN", taskName(part, layout)])),
  stop: async (part, layout) =>
    void (await run("schtasks", ["/End", "/TN", taskName(part, layout)])),
  restart: async (part, layout) => {
    await run("schtasks", ["/End", "/TN", taskName(part, layout)]);
    await must("schtasks", ["/Run", "/TN", taskName(part, layout)]);
  },
  async status(part, layout) {
    const query = await run("schtasks", ["/Query", "/TN", taskName(part, layout), "/FO", "LIST"]);
    const state = /Status:\s*(.+)/.exec(query.stdout)?.[1]?.trim() ?? "not installed";
    return { installed: query.ok, running: state === "Running", detail: state };
  },
  logs: (part, layout, follow, attach) => tailFile(logFile(part, layout), follow, attach),
  recent: async (part, layout) => lastLines(logFile(part, layout)),
  uninstall: async (part, layout) =>
    void (await run("schtasks", ["/Delete", "/TN", taskName(part, layout), "/F"])),
};

/**
 * Runs `command` once as a Task Scheduler task of its own. What a task started can end with it, so
 * work that stops the server's task cannot run below it.
 */
export async function runAsOneTask(
  name: string,
  command: readonly string[],
  layout: Layout,
): Promise<void> {
  const task = `${taskName("server", layout)}-${name}`;
  await must("schtasks", [
    "/Create",
    "/TN",
    task,
    "/TR",
    command.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)).join(" "),
    "/SC",
    "ONCE",
    "/ST",
    "00:00",
    "/RL",
    "LIMITED",
    "/F",
  ]);
  await must("schtasks", ["/Run", "/TN", task]);
}

async function tailFile(file: string, follow: boolean, attach: Ui["attach"]): Promise<number> {
  if (!existsSync(file)) return 1;
  if (process.platform === "win32") {
    const command = `Get-Content -LiteralPath '${file.replaceAll("'", "''")}' -Tail 200${follow ? " -Wait" : ""}`;
    return attach("powershell.exe", ["-NoProfile", "-Command", command]);
  }
  return attach("tail", ["-n", "200", ...(follow ? ["-f"] : []), file]);
}

/** The lines `recent` reads, and the end of a log file it reads them from. */
const RECENT_LINES = 500;
const RECENT_BYTES = 256 * 1024;

function lastLines(file: string): string[] {
  if (!existsSync(file)) return [];
  const size = statSync(file).size;
  const length = Math.min(size, RECENT_BYTES);
  const buffer = Buffer.alloc(length);
  const handle = openSync(file, "r");
  try {
    readSync(handle, buffer, 0, length, size - length);
  } finally {
    closeSync(handle);
  }
  const lines = buffer.toString("utf8").split(/\r?\n/);
  // A read that starts inside the file starts inside a line too.
  if (length < size) lines.shift();
  return lines.filter((line) => line !== "").slice(-RECENT_LINES);
}

/**
 * Stops the tunnel within this call, for a server that leaves its port right after. The connector
 * takes no new visitor from the moment it is told, so a slow end is not waited for.
 */
export function stopTunnelNow(manager: ServiceManager, layout: Layout): void {
  const stop = {
    systemd: ["systemctl", "--user", "stop", `${serviceName("tunnel", layout)}.service`],
    launchd: ["launchctl", "bootout", `${domain()}/${launchdLabel("tunnel", layout)}`],
    schtasks: ["schtasks", "/End", "/TN", taskName("tunnel", layout)],
    none: null,
  }[manager];
  if (stop) spawnSync(stop[0]!, stop.slice(1), { stdio: "ignore", timeout: 3_000 });
}

export const servicesFor = (manager: ServiceManager): Services | null =>
  manager === "systemd"
    ? systemd
    : manager === "launchd"
      ? launchd
      : manager === "schtasks"
        ? schtasks
        : null;
