/**
 * The person's last press of a mouse button or key, which pays for one thing a page asks of the
 * shell. Times are milliseconds of any one clock.
 */
export class Press {
  private at: number | null = null;
  private last = -Infinity;

  note(now: number): void {
    this.at = now;
    this.last = now;
  }

  /** Whether an unspent press is at most `within` old; it is spent by the answer. */
  take(now: number, within: number): boolean {
    const fresh = this.at !== null && now - this.at <= within;
    if (fresh) this.at = null;
    return fresh;
  }

  /** Whether the person pressed anything within that time, spent or not. */
  recent(now: number, within: number): boolean {
    return now - this.last <= within;
  }
}
