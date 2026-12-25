import type { Database } from "@novogent/db";

import type { MemoryStanding } from "../schemas/missing-parts";
import { memoryAnswers } from "./runtime";

// Whether the company's memory answers the Bots, as their chats say it. A Bot whose recall found
// nothing cannot tell an empty memory from a silent one, so the server says it to the person.

/** While memory is silent it is asked this often whether it answers again. */
const LOOK_AGAIN_MS = 30_000;
/** The provider brings an unsaved turn again for nine minutes and then gives it up. */
const GIVEN_UP_MS = 12 * 60_000;
/** A chat says for a day that something was not saved. */
const LOST_SHOWS_MS = 24 * 60 * 60_000;

export class MemorySilence {
  private since: number | null = null;
  /** The last recall that failed, by Bot. */
  private readonly failed = new Map<string, number>();
  /** Turns memory did not take yet, by the Bot and the event's id. */
  private readonly unsaved = new Map<string, { botId: string; at: number }>();
  private readonly lost = new Map<string, number>();
  private readonly listeners = new Map<string, Set<(standing: MemoryStanding) => void>>();
  private timer: ReturnType<typeof setInterval> | null = null;

  /** `answers`: whether memory answers now; true as well when it is turned off. */
  constructor(
    private readonly answers: () => Promise<boolean>,
    private readonly now: () => number = Date.now,
  ) {}

  /** A recall for the Bot, answered or not. */
  recalled(botId: string, answered: boolean): void {
    if (!answered) this.failed.set(botId, this.now());
    if (answered === (this.since === null)) return;
    this.since = answered ? null : this.now();
    this.changed();
  }

  /** A turn brought to memory, by its event: taken, or not taken and to be brought again. */
  brought(botId: string, event: string, taken: boolean): void {
    const key = JSON.stringify([botId, event]);
    if (taken) this.unsaved.delete(key);
    else if (!this.unsaved.has(key)) this.unsaved.set(key, { botId, at: this.now() });
    this.keepTime();
  }

  /**
   * Whether a recall for the Bot since `since` failed in a silence that still lasts; null when
   * memory is silent and no recall of that turn says so.
   */
  missed(botId: string, since: number): boolean | null {
    if (this.since === null) return false;
    return (this.failed.get(botId) ?? 0) >= since ? true : null;
  }

  standing(botId: string): MemoryStanding {
    const lost = this.lost.get(botId);
    return {
      since: this.since,
      lost: lost !== undefined && this.now() - lost < LOST_SHOWS_MS ? lost : null,
    };
  }

  subscribe(botId: string, listener: (standing: MemoryStanding) => void): () => void {
    const set = this.listeners.get(botId) ?? new Set();
    this.listeners.set(botId, set.add(listener));
    return () => {
      set.delete(listener);
      if (set.size === 0 && this.listeners.get(botId) === set) this.listeners.delete(botId);
    };
  }

  /** Asks a silent memory again, and gives up the turns the provider no longer brings. */
  async look(): Promise<void> {
    let moved = false;
    if (this.since !== null && (await this.answers().catch(() => false))) {
      this.since = null;
      moved = true;
    }
    for (const [key, { botId, at }] of this.unsaved)
      if (this.now() - at >= GIVEN_UP_MS) {
        this.unsaved.delete(key);
        this.lost.set(botId, this.now());
        moved = true;
      }
    if (moved) this.changed();
    else this.keepTime();
  }

  private changed(): void {
    this.keepTime();
    for (const [botId, set] of this.listeners) {
      const standing = this.standing(botId);
      for (const listener of set) listener(standing);
    }
  }

  private keepTime(): void {
    const waits = this.since !== null || this.unsaved.size > 0;
    if (waits && !this.timer) {
      this.timer = setInterval(() => void this.look(), LOOK_AGAIN_MS);
      this.timer.unref();
    } else if (!waits && this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

const silences = new WeakMap<Database, MemorySilence>();

export function memorySilence(db: Database): MemorySilence {
  let silence = silences.get(db);
  if (!silence) {
    silence = new MemorySilence(() => memoryAnswers(db));
    silences.set(db, silence);
  }
  return silence;
}
