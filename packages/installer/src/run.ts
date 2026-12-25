import { execFile, spawn, type ChildProcess } from "node:child_process";
import { accessSync, constants, createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { delimiter, join } from "node:path";
import { stripVTControlCharacters } from "node:util";

export interface RunResult {
  ok: boolean;
  code: number | null;
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  timeoutMs?: number;
  input?: string;
  /** On Windows, hands the arguments over as written, for a program that reads its own quotes. */
  verbatim?: boolean;
  /** Ends the program when aborted; the result, a failed one, still comes after its exit. */
  signal?: AbortSignal;
}

/** Runs a program without a shell and collects its output; never throws for a failed exit. */
export function run(command: string, args: readonly string[], options: RunOptions = {}) {
  return new Promise<RunResult>((done) => {
    const child = execFile(
      command,
      args,
      {
        env: options.env ?? process.env,
        cwd: options.cwd,
        timeout: options.timeoutMs ?? 60_000,
        maxBuffer: 16 << 20,
        windowsHide: true,
        windowsVerbatimArguments: options.verbatim ?? false,
        signal: options.signal,
      },
      (error, stdout, stderr) => {
        const code =
          error && typeof (error as { code?: unknown }).code === "number"
            ? ((error as { code: number }).code ?? null)
            : error
              ? null
              : 0;
        const finish = () =>
          done({ ok: !error, code, stdout: String(stdout), stderr: String(stderr) });
        // Node calls back for an abort as soon as it signals the program, which may still write.
        const running =
          child.pid !== undefined && child.exitCode === null && child.signalCode === null;
        if (options.signal?.aborted && running) child.once("exit", finish);
        else finish();
      },
    );
    if (options.input !== undefined) child.stdin?.end(options.input);
  });
}

/**
 * Runs a program with its input read from `input` and its output written to `output`, files too
 * large to hold in memory (a database dump); only the error output is collected. An aborted `signal`
 * ends the program and the writing, and the result, a failed one, still comes after its exit.
 */
export async function runStreaming(
  command: string,
  args: readonly string[],
  files: { input?: string; output?: string },
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<RunResult> {
  const child = spawn(command, args, {
    stdio: [files.input ? "pipe" : "ignore", files.output ? "pipe" : "ignore", "pipe"],
    windowsHide: true,
    signal,
  });
  const timer = setTimeout(() => child.kill("SIGTERM"), timeoutMs);
  let stderr = "";
  child.stderr?.on("data", (chunk: Buffer) => {
    if (stderr.length < 64 << 10) stderr += String(chunk);
  });
  const exited = new Promise<number | null>((done) => {
    // An abort is an error too, of a program that started and has yet to close.
    child.on("error", () => {
      if (child.pid === undefined) done(null);
    });
    child.on("close", (code) => done(code));
  });
  const streams = [
    files.input && child.stdin
      ? pipeline(createReadStream(files.input), child.stdin, { signal })
      : null,
    files.output && child.stdout
      ? pipeline(child.stdout, createWriteStream(files.output), { signal })
      : null,
  ];
  const piped = await Promise.allSettled(streams.filter((stream) => stream !== null));
  const code = await exited;
  clearTimeout(timer);
  const broken = piped.find((result) => result.status === "rejected");
  return {
    ok: code === 0 && !broken,
    code,
    stdout: "",
    stderr: broken ? `${stderr}\n${String(broken.reason)}` : stderr,
  };
}

/**
 * Starts a program with no terminal (one that would ask on it reads end-of-file and goes on or
 * stops) and hands each line of its output to `line`, without terminal control codes; `\r` ends a
 * line too. `exit` resolves its exit code, 127 when it could not start.
 */
export function relayLines(
  command: string,
  args: readonly string[],
  options: { env?: NodeJS.ProcessEnv; cwd?: string },
  line: (text: string) => void,
): { child: ChildProcess; exit: Promise<number> } {
  const child = spawn(command, args, {
    env: options.env ?? process.env,
    ...(options.cwd ? { cwd: options.cwd } : {}),
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let rest = "";
  const send = (text: string) => {
    const clean = stripVTControlCharacters(text).trimEnd();
    if (clean) line(clean);
  };
  const push = (chunk: string) => {
    const parts = (rest + chunk).split(/\r\n|\n|\r/);
    rest = parts.pop() ?? "";
    for (const part of parts) send(part);
  };
  child.stdout.setEncoding("utf8").on("data", push);
  child.stderr.setEncoding("utf8").on("data", push);
  const exit = new Promise<number>((done) => {
    child.once("error", () => done(127));
    child.once("close", (code) => {
      send(rest);
      rest = "";
      done(code ?? 1);
    });
  });
  return { child, exit };
}

const isExecutable = (file: string) => {
  try {
    accessSync(file, process.platform === "win32" ? constants.F_OK : constants.X_OK);
    return true;
  } catch {
    return false;
  }
};

/** The first `name` on `PATH` (and in `extra` folders), as the shell would find it, or null. */
export function which(name: string, extra: readonly string[] = []): string | null {
  const folders = [...(process.env.PATH ?? "").split(delimiter), ...extra].filter(Boolean);
  const names =
    process.platform === "win32"
      ? (process.env.PATHEXT ?? ".EXE;.CMD;.BAT").split(";").map((ext) => name + ext.toLowerCase())
      : [name];
  for (const folder of folders)
    for (const candidate of names) {
      const file = join(folder, candidate);
      if (isExecutable(file)) return file;
    }
  return null;
}
