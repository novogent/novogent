import { spawn, type ChildProcess } from "node:child_process";

import { inContainer } from "./detect/system";

/**
 * Keeps the computer the server runs on from falling asleep on its idle timer, with the operating
 * system's own tool held open as a child process: `caffeinate` on macOS, `systemd-inhibit` on Linux
 * and a PowerShell that holds `SetThreadExecutionState` on Windows. Ending the child releases it,
 * and the tool also ends with the server, so a stopped server never keeps the computer awake.
 * Closing a laptop's lid or choosing Sleep still sleeps it.
 */

/** The program and its arguments that hold the computer awake while they run; null where none is. */
export function keepAwakeCommand(
  platform: NodeJS.Platform,
  serverPid: number,
): { command: string; args: string[] } | null {
  switch (platform) {
    case "darwin":
      // `-i` holds off idle sleep; `-w` ends caffeinate when the server's process ends.
      return { command: "caffeinate", args: ["-i", "-w", String(serverPid)] };
    case "linux":
      return {
        command: "systemd-inhibit",
        args: [
          "--what=idle:sleep",
          "--who=Novogent",
          "--why=Bots are working",
          "--mode=block",
          "sleep",
          "infinity",
        ],
      };
    case "win32":
      // ES_CONTINUOUS | ES_SYSTEM_REQUIRED (0x80000001, written in decimal: a hex literal past
      // Int32 is negative in Windows PowerShell), held by the thread that set it until the
      // process ends; the loop ends it with the server.
      return {
        command: "powershell.exe",
        args: [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          [
            `$k = Add-Type -Name Power -Namespace Novogent -PassThru -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'`,
            "[void]$k::SetThreadExecutionState(2147483649)",
            `while (Get-Process -Id ${serverPid} -ErrorAction SilentlyContinue) { Start-Sleep -Seconds 30 }`,
          ].join("; "),
        ],
      };
    default:
      return null;
  }
}

/** Whether keeping the computer awake means anything here: not in a container, not elsewhere. */
export function keepAwakeApplies(platform: NodeJS.Platform = process.platform): boolean {
  return keepAwakeCommand(platform, process.pid) !== null && !inContainer();
}

export interface Wakefulness {
  /** Holds the computer awake, or lets it sleep again; repeating the same wish does nothing. */
  set(awake: boolean): void;
  /** Whether the tool holds the computer awake now. */
  holding(): boolean;
}

type Spawn = (command: string, args: string[]) => ChildProcess;

/**
 * The one hold this server keeps. A tool that ends by itself (refused, missing) is logged and not
 * started again until the wish changes, so a computer that cannot be held is not retried in a loop.
 */
export function wakefulness(
  options: {
    log?: (line: string) => void;
    platform?: NodeJS.Platform;
    spawn?: Spawn;
  } = {},
): Wakefulness {
  const log = options.log ?? (() => undefined);
  const run: Spawn =
    options.spawn ??
    ((command, args) => spawn(command, args, { stdio: "ignore", windowsHide: true }));
  let child: ChildProcess | null = null;
  let wished = false;
  const release = () => {
    const held = child;
    child = null;
    held?.kill();
  };
  return {
    set(awake) {
      if (awake === wished) return;
      wished = awake;
      if (!awake) {
        release();
        return;
      }
      const tool = keepAwakeCommand(options.platform ?? process.platform, process.pid);
      if (!tool) return;
      const started = run(tool.command, tool.args);
      child = started;
      const ended = (reason: string) => {
        if (child !== started) return;
        child = null;
        log(`keep awake: ${tool.command} ${reason}; the computer may sleep`);
      };
      started.once("error", (error) => ended(`did not start (${error.message})`));
      started.once("exit", (code, signal) => ended(`ended (${signal ?? `exit ${String(code)}`})`));
    },
    holding: () => child !== null,
  };
}
