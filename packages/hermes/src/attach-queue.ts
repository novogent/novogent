import { availableParallelism } from "node:os";

/**
 * How many `hermes gateway attach` runs go at once: half the processor's threads, at least 2. Each
 * is a Python process of about 1.5 s of processor time, and the chat list attaches every Bot after
 * a start. On 20 threads with 32 Bots, all at once opened a chat after about 6 s; 10 at once opened
 * it after about 3 s and every Bot within 11 s, and 5 at once took 15 s for every Bot.
 */
export function attachLimit(): number {
  return Math.max(2, Math.floor(availableParallelism() / 2));
}

const PREFERRED_KEPT = 64;

export class AttachUnavailable extends Error {}

interface Waiting {
  urgent: boolean;
  profile: string;
  start: () => void;
}

/**
 * A foreground chat has one extra slot. Repeated changes of focus cannot start a process
 * per click or use up the attach capacity of another installation.
 */
export class AttachQueue {
  private running = 0;
  private readonly waiting: Waiting[] = [];
  private readonly preferred = new Set<string>();

  constructor(
    private readonly limit: number = attachLimit(),
    private readonly capacity = limit * 32,
    private readonly waitMs = 120_000,
  ) {}

  /** Runs `task`, the attach of `profile`, when its turn comes. */
  run<T>(profile: string, task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      signal?.throwIfAborted();
      const urgent = this.preferred.delete(profile);
      let timer: ReturnType<typeof setTimeout> | undefined;
      const clean = () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", cancel);
      };
      const cancel = () => {
        const at = this.waiting.indexOf(entry);
        if (at < 0) return;
        this.waiting.splice(at, 1);
        clean();
        reject(signal?.reason ?? new AttachUnavailable("Hermes attach queue timed out"));
      };
      const entry: Waiting = {
        profile,
        urgent,
        start: () => {
          clean();
          this.running++;
          const execute = async () => {
            try {
              resolve(await task());
            } catch (error) {
              reject(error);
            } finally {
              this.running--;
              this.next();
            }
          };
          void execute();
        },
      };
      if (this.canStart(entry)) return entry.start();
      if (this.waiting.length >= this.capacity)
        return reject(new AttachUnavailable("Hermes attach queue is full"));
      timer = setTimeout(cancel, this.waitMs);
      signal?.addEventListener("abort", cancel, { once: true });
      if (urgent) this.waiting.unshift(entry);
      else this.waiting.push(entry);
    });
  }

  private canStart(entry: Waiting): boolean {
    return this.running < this.limit || (entry.urgent && this.running === this.limit);
  }

  /** Move the chat a person just opened to the first free slot. */
  prefer(profile: string): void {
    const at = this.waiting.findIndex((entry) => entry.profile === profile);
    if (at === -1) {
      this.preferred.delete(profile);
      this.preferred.add(profile);
      // Only the latest few count; a Bot already attached stays named here until it attaches again.
      const oldest = this.preferred.values().next();
      if (this.preferred.size > PREFERRED_KEPT && !oldest.done) this.preferred.delete(oldest.value);
      return;
    }
    const [entry] = this.waiting.splice(at, 1);
    if (!entry) return;
    entry.urgent = true;
    this.waiting.unshift(entry);
    this.next();
  }

  private next(): void {
    while (this.waiting[0] && this.canStart(this.waiting[0])) {
      this.waiting.shift()?.start();
    }
  }
}
