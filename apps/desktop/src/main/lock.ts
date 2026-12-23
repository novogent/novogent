import type { LockAfter } from "../shared/channels.ts";

export interface LockHost {
  /** The person's choice, or null while the lock is off. */
  after(): LockAfter | null;
  /** Asks the system who is there: true only for the person this computer knows. */
  verify(): Promise<boolean>;
  /** Puts every window away and takes names and texts out of the tray and the notes. */
  hide(): void;
  /** Brings back what `hide` put away. */
  restore(): void;
}

/**
 * Keeps Novogent's windows, notes and tray lines from whoever sits down at an unlocked computer.
 * It protects what is on the screen, not the files on the disk: the computer's own account does that.
 */
export class AppLock {
  locked = false;
  private asking: Promise<boolean> | null = null;
  private next: (() => void) | null = null;
  private readonly host: LockHost;

  constructor(host: LockHost) {
    this.host = host;
  }

  lock(): void {
    if (this.locked || this.host.after() === null) return;
    this.locked = true;
    this.host.hide();
  }

  /** Locks once the computer has rested as long as the person chose. */
  tick(idleSeconds: number): void {
    const after = this.host.after();
    if (after && idleSeconds >= after * 60) this.lock();
  }

  /**
   * Runs `act` now, or once the person is known. Several asks share one question, and the last
   * one asked for is what opens.
   */
  pass(act: () => void): void {
    if (!this.locked) return act();
    this.next = act;
    void this.unlock();
  }

  unlock(): Promise<boolean> {
    if (!this.locked) return Promise.resolve(true);
    this.asking ??= this.host
      .verify()
      .catch(() => false)
      .then((known) => {
        const act = this.next;
        this.asking = null;
        this.next = null;
        if (!known) return false;
        this.open();
        act?.();
        return true;
      });
    return this.asking;
  }

  /** Ends the lock without a question, once nothing of the person's is left to protect. */
  open(): void {
    if (!this.locked) return;
    this.locked = false;
    this.host.restore();
  }
}
