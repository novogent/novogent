/** What a Bot ran on this computer since the app started. It is never written to the disk. */
export interface Run {
  id: number;
  at: number;
  server: string;
  bot: string;
  /** What the Bot asked for, as the question would name it. */
  command: string;
  /** What ran for it, word for word: Hermes sends one call as several scripts. */
  scripts: string[];
  /** The exit code of the last one; null while one runs. */
  result: number | null;
}

const KEPT = 200;
const COMMAND_MOST = 2_000;
const SCRIPT_MOST = 8_000;
const SCRIPTS_KEPT = 20;

export class Runs {
  /** How many run now, also those the list no longer keeps. */
  running = 0;
  private list: Run[] = [];
  private count = 0;
  /** The entry of a call, and how many of its scripts run. */
  private readonly calls = new WeakMap<object, { entry: Run; running: number }>();
  private readonly listeners = new Set<() => void>();

  /** Newest first. */
  read(): readonly Readonly<Run>[] {
    return this.list;
  }

  /** Empties the list; what still runs is counted until it ends. */
  clear(): void {
    this.list = [];
    this.tell();
  }

  follow(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Notes a script of `call` that starts; the answer notes its end. */
  begin(
    call: object,
    { script, ...run }: Pick<Run, "at" | "server" | "bot" | "command"> & { script: string },
  ): (result: number) => void {
    const held = this.calls.get(call) ?? { entry: this.add(run), running: 0 };
    this.calls.set(call, held);
    const { entry } = held;
    if (entry.scripts.length < SCRIPTS_KEPT) entry.scripts.push(script.slice(0, SCRIPT_MOST));
    entry.result = null;
    held.running += 1;
    this.running += 1;
    this.tell();
    return (result) => {
      this.running -= 1;
      held.running -= 1;
      if (held.running === 0) entry.result = result;
      this.tell();
    };
  }

  private add(run: Pick<Run, "at" | "server" | "bot" | "command">): Run {
    this.count += 1;
    const command = run.command.slice(0, COMMAND_MOST);
    const entry: Run = { ...run, id: this.count, command, scripts: [], result: null };
    this.list = [entry, ...this.list].slice(0, KEPT);
    return entry;
  }

  private tell(): void {
    for (const listener of this.listeners) listener();
  }
}
