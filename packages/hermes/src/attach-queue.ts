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

interface Waiting {
  profile: string;
  start: () => void;
}

/**
 * Spaces out the attach runs of one Hermes: at most `limit` at once, in the order they were asked
 * for, except that a profile `prefer` names starts at once, since a person waits on its chat.
 */
export class AttachQueue {
  private running = 0;
  private readonly waiting: Waiting[] = [];
  private readonly preferred = new Set<string>();

  constructor(private readonly limit: number = attachLimit()) {}

  /** Runs `task`, the attach of `profile`, when its turn comes. */
  run<T>(profile: string, task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const start = () => {
        this.running += 1;
        task()
          .then(resolve, reject)
          .finally(() => {
            this.running -= 1;
            this.next();
          });
      };
      if (this.preferred.delete(profile) || this.running < this.limit) start();
      else this.waiting.push({ profile, start });
    });
  }

  /**
   * Moves `profile`'s attach ahead of the others: a waiting one starts now, and one not asked for
   * yet starts as soon as it is.
   */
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
    entry?.start();
  }

  private next(): void {
    while (this.running < this.limit) {
      const entry = this.waiting.shift();
      if (!entry) return;
      entry.start();
    }
  }
}
