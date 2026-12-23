/** A tab counts as in use this long after the person last touched it. */
export const ACTIVE_FOR_MS = 2 * 60_000;
/** While the person is at the device, the tab says so this often, so the server keeps it. */
export const REPORT_EVERY_MS = 20_000;

/** What one tab tells the server about where the person is. */
export interface PresenceReport {
  tab: string;
  /** The tab's count of messages so far: each request travels alone, so a late one is dropped. */
  seq: number;
  /** The notification device this browser signed up as, if it did. */
  device?: string;
  /** In front, in a focused window, and touched lately. */
  active: boolean;
  /** At this device: touched lately, in front or not, or watching a reply come in on screen. */
  here: boolean;
  /** The conversation open in front of the person; no note about it goes out meanwhile. */
  viewing?: string;
  /** The person talks with a Bot here, so no other Bot rings. */
  onCall?: true;
}

/** A tab's last message: it was closed, reloaded or put away. */
export interface PresenceGone {
  tab: string;
  seq: number;
  gone: true;
}

/** The clock and timers the tracker runs on; tests pass a fake one. */
export interface PresenceClock {
  now(): number;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  setInterval(run: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

const realClock: PresenceClock = {
  now: () => Date.now(),
  setTimeout: (run, ms) => setTimeout(run, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  setInterval: (run, ms) => setInterval(run, ms),
  clearInterval: (handle) => clearInterval(handle as ReturnType<typeof setInterval>),
};

export interface PresenceOptions {
  tab: string;
  send: (message: PresenceReport | PresenceGone) => void;
  /** Whether the tab is in front of the person when the tracker starts. */
  front: boolean;
  clock?: PresenceClock;
}

/**
 * Where the person is, as one tab sees it, told to the server when it changes and every 20
 * seconds while the person is at the device. Every tab reports, with notifications on or not: a
 * person in the app needs no buzz elsewhere. The platform calls `touch` on input, `setFront` as
 * the window comes and goes, and `setViewing` and `setReplying` as the screen changes.
 */
export class PresenceTracker {
  private readonly clock: PresenceClock;
  private touchedAt: number;
  /** When a reply was last coming in on screen while the tab was in front. */
  private watchedAt = 0;
  private wasWatching = false;
  private front: boolean;
  private viewing: string | null = null;
  private replying = false;
  private onCall = false;
  private device: string | null = null;
  private seq = 0;
  private said = "";
  private started = false;
  private every: unknown = null;
  private lapse: unknown = null;

  private readonly options: PresenceOptions;

  constructor(options: PresenceOptions) {
    this.options = options;
    this.clock = options.clock ?? realClock;
    this.front = options.front;
    this.touchedAt = this.clock.now();
  }

  get active(): boolean {
    return this.front && this.clock.now() - this.touchedAt < ACTIVE_FOR_MS;
  }

  get here(): boolean {
    return this.clock.now() - Math.max(this.touchedAt, this.watchedAt) < ACTIVE_FOR_MS;
  }

  /** The report as it stands, before it is numbered. */
  private report(): Omit<PresenceReport, "seq"> {
    return {
      tab: this.options.tab,
      ...(this.device ? { device: this.device } : {}),
      active: this.active,
      here: this.here,
      ...(this.viewing && this.front ? { viewing: this.viewing } : {}),
      ...(this.onCall ? { onCall: true } : {}),
    };
  }

  /** Starts reporting, or resumes after `leave` (a page back from the back-forward cache). */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.tell(true);
  }

  /**
   * Tells the server the tab has gone and stops, so nothing follows the goodbye (a window going
   * behind as the page unloads would otherwise bring the tab back); `start` resumes it.
   */
  leave(): void {
    if (!this.started) return;
    this.started = false;
    if (this.every !== null) this.clock.clearInterval(this.every);
    if (this.lapse !== null) this.clock.clearTimeout(this.lapse);
    this.every = null;
    this.lapse = null;
    this.said = "";
    this.options.send({ tab: this.options.tab, seq: ++this.seq, gone: true });
  }

  /** The person did something here, or opened the app from a notification. */
  touch(): void {
    const before = this.state();
    this.touchedAt = this.clock.now();
    if (this.state() !== before) this.tell();
  }

  setFront(front: boolean): void {
    if (front === this.front) return;
    this.front = front;
    this.tell();
  }

  setViewing(conversation: string | null): void {
    if (conversation === this.viewing) return;
    this.viewing = conversation;
    this.tell();
  }

  /** A reply comes in on screen: a person watching it touches nothing and is still here. */
  setReplying(replying: boolean): void {
    if (replying === this.replying) return;
    this.replying = replying;
    this.tell();
  }

  /** A call may last long without a touch, so the tab keeps saying so until it ends. */
  setOnCall(onCall: boolean): void {
    if (onCall === this.onCall) return;
    this.onCall = onCall;
    this.tell();
  }

  setDevice(device: string | null): void {
    if (device === this.device) return;
    this.device = device;
    this.tell();
  }

  private state(): string {
    return `${this.active} ${this.here}`;
  }

  private tell(always = false): void {
    if (!this.started) return;
    const now = this.clock.now();
    // Watching until now, or just stopped (the reply landed, the window went behind): the two
    // minutes count from here.
    const watching = this.replying && this.front;
    if (this.wasWatching || watching) this.watchedAt = now;
    this.wasWatching = watching;
    const report = this.report();
    const text = JSON.stringify(report);
    if (always || text !== this.said) {
      this.said = text;
      this.options.send({ ...report, seq: ++this.seq });
    }
    // Going quiet is a change too: look again when the two minutes run out.
    if (this.lapse !== null) this.clock.clearTimeout(this.lapse);
    this.lapse = null;
    const lapses = [this.touchedAt, this.watchedAt]
      .map((at) => at + ACTIVE_FOR_MS)
      .filter((at) => at > now);
    if (lapses.length > 0)
      this.lapse = this.clock.setTimeout(() => this.tell(), Math.min(...lapses) - now + 50);
    // One steady beat while here, not restarted by each touch, so moving about cannot hold it off.
    const beats = this.here || this.onCall;
    if (beats && this.every === null)
      this.every = this.clock.setInterval(() => this.tell(true), REPORT_EVERY_MS);
    if (!beats && this.every !== null) {
      this.clock.clearInterval(this.every);
      this.every = null;
    }
  }
}
