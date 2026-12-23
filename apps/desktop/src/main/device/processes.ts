import { execFile, execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

/** A process as the system lists it; `marked` when its environment shows the command that started it. */
export interface ListedProcess {
  pid: number;
  parent: number;
  marked: boolean;
}

const LIST_MS = 3_000;
const LIST_BYTES = 64 << 20;
/** `-E` appends the environment, which macOS leaves out for programs of its own. */
const PS = ["-Aww", "-E", "-o", "pid=,ppid=,command="];
const POWERSHELL = [
  "-NoProfile",
  "-NonInteractive",
  "-Command",
  'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }',
];

/**
 * Which commands' processes are looked for. `others` still run: Hermes hands variables from one
 * command to the next, so a process of theirs may carry a wanted marker beside its own.
 */
export interface Markers {
  wanted: readonly string[];
  /** Read after the list was taken, so a command that started meanwhile is among them. */
  others: () => readonly string[];
}

const isMarked = (environment: string, { wanted }: Markers, others: readonly string[]) =>
  wanted.some((it) => environment.includes(it)) && !others.some((it) => environment.includes(it));

export function readList(text: string, markers: Markers): ListedProcess[] {
  const others = markers.others();
  return text.split("\n").flatMap((line) => {
    const found = /^\s*(\d+)\s+(\d+)(.*)$/.exec(line);
    if (!found) return [];
    const [, pid, parent, rest = ""] = found;
    const marked = isMarked(rest, markers, others);
    return [{ pid: Number(pid), parent: Number(parent), marked }];
  });
}

function readProc(markers: Markers): ListedProcess[] {
  const others = markers.others();
  return readdirSync("/proc").flatMap((name) => {
    if (!/^\d+$/.test(name)) return [];
    try {
      const environment = readFileSync(`/proc/${name}/environ`, "latin1");
      // The name in brackets may hold spaces and brackets itself.
      const stat = readFileSync(`/proc/${name}/stat`, "latin1");
      const parent = Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]);
      return [{ pid: Number(name), parent, marked: isMarked(environment, markers, others) }];
    } catch {
      // Gone since, or another user's.
      return [];
    }
  });
}

/** Lists nothing when the system does not answer: a command's own group is killed all the same. */
export function listProcesses(markers: Markers): Promise<ListedProcess[]> {
  if (process.platform === "linux")
    return Promise.resolve()
      .then(() => readProc(markers))
      .catch(() => []);
  const [file, args] =
    process.platform === "win32" ? ["powershell.exe", POWERSHELL] : ["/bin/ps", PS];
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      { timeout: LIST_MS, maxBuffer: LIST_BYTES, windowsHide: true, encoding: "latin1" },
      (error, text) => resolve(error ? [] : readList(text, markers)),
    );
  });
}

/** The same without a turn of the event loop, for an app that is quitting. */
export function listProcessesNow(markers: Markers): ListedProcess[] {
  try {
    if (process.platform === "linux") return readProc(markers);
    // `taskkill /T` walks the tree itself, and starting PowerShell would hold the quit up.
    if (process.platform === "win32") return [];
    const options = { timeout: LIST_MS, maxBuffer: LIST_BYTES, encoding: "latin1" } as const;
    return readList(execFileSync("/bin/ps", PS, options), markers);
  } catch {
    return [];
  }
}

/** What a command started and still runs: everything marked, and everything below its shell. */
export function startedBy(
  shell: number,
  shellRuns: boolean,
  list: readonly ListedProcess[],
): number[] {
  const found = new Set(list.filter((each) => each.marked).map((each) => each.pid));
  // A shell that ended may have left its number to a stranger, whose children are not the command's.
  const below = new Set(shellRuns || !list.some((each) => each.pid === shell) ? [shell] : []);
  for (let size = -1; size !== below.size;) {
    size = below.size;
    for (const { pid, parent } of list) if (below.has(parent)) below.add(pid);
  }
  below.delete(shell);
  for (const pid of below) found.add(pid);
  found.delete(process.pid);
  return [...found];
}

/** Ends a command's process group, or on Windows the tree below its shell. */
export function killGroup(shell: number, now = false): void {
  if (process.platform === "win32") {
    const args = ["/PID", String(shell), "/T", "/F"];
    try {
      if (now)
        execFileSync("taskkill", args, { windowsHide: true, timeout: LIST_MS, stdio: "ignore" });
      else execFile("taskkill", args, { windowsHide: true }, () => undefined);
    } catch {
      // Gone already.
    }
    return;
  }
  kill(-shell);
}

export function kill(pid: number): void {
  try {
    process.kill(pid, "SIGKILL");
  } catch {
    // Gone already.
  }
}
