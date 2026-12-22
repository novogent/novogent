import { wallClock } from "../reader-clock.ts";

/** What a small clock shows of a run: its hands at the end, and the minutes it took on the rim. */
export interface RunFace {
  /** Where the hands stand, in degrees from twelve on the reader's clock. */
  hour: number;
  minute: number;
  /** The rim's minutes up to the minute hand, 60 at most; null when the start isn't known. */
  ran: number | null;
}

export function runFace(from: number | null, to: number): RunFace {
  const end = wallClock(to);
  const minutes = end.mi + end.s / 60;
  return {
    hour: (end.h % 12) * 30 + minutes / 2,
    minute: minutes * 6,
    ran: from === null ? null : Math.min(60, Math.max(0, (to - from) / 60_000)),
  };
}
