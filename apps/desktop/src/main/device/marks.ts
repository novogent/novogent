import { createHash, randomBytes } from "node:crypto";

/** A message with files may be on its way for a while before the server asks about its mark. */
const WAITS_MS = 10 * 60_000;

/** One Bot's conversation as this app names it; `topic` null is the main one. */
export interface Place {
  botId: string;
  topic: string | null;
}

/** A mark as the server names its turn, so neither side repeats the mark itself. */
export const markDigest = (mark: string): string => createHash("sha256").update(mark).digest("hex");

interface Given extends Place {
  account: string;
  window: object;
  at: number;
}

/** The marks given for messages that have not reached the server yet. */
export class Marks {
  private readonly given = new Map<string, Given>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** A mark for one message in `place`, sent from `window`. The caller has seen the press for it. */
  give(place: Place, account: string, window: object): string {
    for (const [key, { at }] of this.given) if (!this.waits(at)) this.given.delete(key);
    const mark = randomBytes(32).toString("hex");
    this.given.set(markDigest(mark), { ...place, account, window, at: this.now() });
    return mark;
  }

  /** The window `mark` was given in, once, and only for its own place and account. */
  use(mark: string, place: Place, account: string): object | null {
    const key = markDigest(mark);
    const given = this.given.get(key);
    this.given.delete(key);
    return given &&
      this.waits(given.at) &&
      given.account === account &&
      given.botId === place.botId &&
      given.topic === place.topic
      ? given.window
      : null;
  }

  clear(): void {
    this.given.clear();
  }

  private waits(at: number): boolean {
    const age = this.now() - at;
    return age >= 0 && age < WAITS_MS;
  }
}
