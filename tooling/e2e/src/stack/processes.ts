import { type ChildProcess, spawn } from "node:child_process";
import { closeSync, createWriteStream, mkdirSync, openSync } from "node:fs";
import { createServer } from "node:net";
import { resolve } from "node:path";

/** A process the harness started, with the log file its output goes to. */
export interface StartedProcess {
  readonly name: string;
  readonly child: ChildProcess;
  readonly log: string;
  /** Resolves when the process has exited, with its exit code or signal. */
  readonly exited: Promise<string>;
}

export interface StartOptions {
  readonly name: string;
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly logDir: string;
  /** Writes straight to its log and lets the runner exit first: a process left running after it. */
  readonly outlive?: boolean;
}

/**
 * Starts a command in its own process group, so stopping it also stops the
 * children it forks (tsx and Vite both do), and the terminal's Ctrl-C reaches
 * only the runner, whose teardown stops the group.
 */
export function startProcess(options: StartOptions): StartedProcess {
  mkdirSync(options.logDir, { recursive: true });
  const log = resolve(options.logDir, `${options.name}.log`);
  // A pipe breaks when the runner exits, so a process that outlives it writes to the file itself.
  const file = options.outlive ? openSync(log, "a") : undefined;
  const child = spawn(options.command, [...options.args], {
    cwd: options.cwd,
    env: options.env,
    detached: true,
    stdio: file === undefined ? ["ignore", "pipe", "pipe"] : ["ignore", file, file],
  });
  if (file === undefined) {
    const out = createWriteStream(log, { flags: "a" });
    child.stdout?.pipe(out);
    child.stderr?.pipe(out);
  } else {
    closeSync(file);
    child.unref();
  }
  const exited = new Promise<string>((resolveExit) => {
    child.once("exit", (code, signal) => resolveExit(signal ?? `exit code ${code}`));
    child.once("error", (error) => resolveExit(`spawn error: ${error.message}`));
  });
  return { name: options.name, child, log, exited };
}

/** Stops a started process group: SIGTERM, then SIGKILL when it has not exited after `graceMs`. */
export async function stopProcess(started: StartedProcess, graceMs = 8_000): Promise<void> {
  const pid = started.child.pid;
  if (pid === undefined || started.child.exitCode !== null || started.child.signalCode !== null)
    return;
  signalGroup(pid, "SIGTERM");
  const timer = setTimeout(() => signalGroup(pid, "SIGKILL"), graceMs);
  await started.exited;
  clearTimeout(timer);
  // The leader can exit before a child it forked; the group goes with it.
  signalGroup(pid, "SIGKILL");
}

/** Synchronous last resort for an exiting runner: kills each group outright. */
export function killNow(processes: readonly StartedProcess[]): void {
  for (const started of processes)
    if (started.child.pid !== undefined) signalGroup(started.child.pid, "SIGKILL");
}

function signalGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal);
  } catch {
    // The group is already gone.
  }
}

/** A TCP port free on every local interface at the time of the call. */
export function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, () => {
      const address = server.address();
      server.close(() =>
        typeof address === "object" && address
          ? resolvePort(address.port)
          : reject(new Error("no port assigned")),
      );
    });
  });
}

/**
 * Polls `url` until `ready` accepts the response. Fails early with the log path
 * when the process exits first, and after `timeoutMs` otherwise.
 */
export async function waitForHttp(
  url: string,
  started: StartedProcess | undefined,
  ready: (response: Response) => Promise<boolean> | boolean,
  timeoutMs = 90_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let exit: string | undefined;
  void started?.exited.then((reason) => (exit = reason));
  let last = "no response";
  while (Date.now() < deadline) {
    if (exit !== undefined)
      throw new Error(
        `${started?.name} exited (${exit}) before ${url} answered; see ${started?.log}`,
      );
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
      if (await ready(response)) return;
      last = `status ${response.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((wake) => setTimeout(wake, 250));
  }
  throw new Error(
    `${started?.name ?? url} did not answer at ${url} within ${timeoutMs / 1000} s (${last})${started ? `; see ${started.log}` : ""}`,
  );
}
