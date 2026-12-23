/** What a Bot ran on this computer since the app started. It is never written to the disk. */
export interface Run {
  at: number;
  server: string;
  bot: string;
  command: string;
  /** The exit code; null while it runs. */
  result: number | null;
}

const KEPT = 200;
const COMMAND_MOST = 2_000;

export class Runs {
  private list: Run[] = [];
  private readonly listeners = new Set<() => void>();

  /** Newest first. */
  read(): readonly Readonly<Run>[] {
    return this.list;
  }

  follow(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  /** Notes a command that starts; the answer notes its end. */
  begin(run: Pick<Run, "at" | "server" | "bot" | "command">): (result: number) => void {
    const entry: Run = { ...run, command: run.command.slice(0, COMMAND_MOST), result: null };
    this.list = [entry, ...this.list].slice(0, KEPT);
    this.tell();
    return (result) => {
      entry.result = result;
      this.tell();
    };
  }

  private tell(): void {
    for (const listener of this.listeners) listener();
  }
}
