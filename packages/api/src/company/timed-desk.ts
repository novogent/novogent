import type { Database } from "@novogent/db";

/** The longest one timer waits; a later moment is timed again from there. */
const MAX_TIMER_MS = 6 * 3_600_000;

/** A desk of people's own records with a moment: one timer until the next, and each person's listeners. */
export abstract class TimedDesk {
  private readonly listeners = new Set<(userId: string) => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stopped = true;

  constructor(
    protected readonly db: Database,
    protected readonly now: () => number = Date.now,
  ) {}

  /** Settles what is due at `now` and answers the next moment there is something to do, if any. */
  protected abstract settle(now: Date): Promise<number | null>;

  /** Calls `listener` with each person whose records changed or came due. */
  subscribe(listener: (userId: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Times the next moment; one that passed while the server was away is settled now. */
  async start(): Promise<void> {
    this.stopped = false;
    await this.schedule();
  }

  stop(): void {
    this.stopped = true;
    this.clear();
  }

  protected async schedule(): Promise<void> {
    if (this.stopped) return;
    this.clear();
    const next = await this.settle(new Date(this.now()));
    if (next === null || this.stopped) return;
    this.clear();
    this.timer = setTimeout(
      () => void this.schedule(),
      Math.min(Math.max(0, next - this.now()), MAX_TIMER_MS),
    );
    this.timer.unref?.();
  }

  protected changed(...people: string[]): void {
    for (const userId of new Set(people)) for (const listener of this.listeners) listener(userId);
  }

  private clear(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}
