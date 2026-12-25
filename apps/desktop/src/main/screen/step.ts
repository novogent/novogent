import type { ScreenAnswer } from "../../shared/channels.ts";

export const CANCELLED: ScreenAnswer = { ok: false, problem: "cancelled" };
const FAILED: ScreenAnswer = { ok: false, problem: "failed" };

export interface StepHost<Shot> {
  /** Whether the system lets the app see the screen; tells the person what to do when it does not. */
  allowed(): Promise<boolean>;
  /** Puts the app's windows away. `back` brings back those already gone, whenever it is called. */
  stepAside(): { done: Promise<void>; back: () => void };
  /** Holds the screens as still pictures; none when the person closed the system's own chooser. */
  hold(): Promise<Shot[]>;
  /** Lets the person take a part and mark it. It closes what it opened once `signal` aborts. */
  ask(shots: Shot[], signal: AbortSignal): Promise<ScreenAnswer>;
  /** How long `hold` may take. */
  within: number;
  warn(message: string): void;
}

/** `work`, unless `signal` aborts or `ms` pass first. */
function unlessLate<T>(work: Promise<T>, signal: AbortSignal, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the system gave no picture")), ms);
    signal.addEventListener("abort", () => reject(new Error("cancelled")), { once: true });
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

/**
 * One "Show the screen" from the press to the finished picture, one at a time. However it ends, the
 * app's windows come back.
 */
export class ScreenStep<Shot> {
  private stop: AbortController | null = null;
  private readonly host: StepHost<Shot>;

  constructor(host: StepHost<Shot>) {
    this.host = host;
  }

  get running(): boolean {
    return this.stop !== null;
  }

  cancel(): void {
    this.stop?.abort();
  }

  async take(): Promise<ScreenAnswer> {
    if (this.stop) return CANCELLED;
    const { host } = this;
    const { signal } = (this.stop = new AbortController());
    let back: (() => void) | undefined;
    try {
      if (!(await host.allowed()) || signal.aborted) return CANCELLED;
      const aside = host.stepAside();
      back = aside.back;
      await aside.done;
      if (signal.aborted) return CANCELLED;
      const shots = await unlessLate(host.hold(), signal, host.within);
      if (shots.length === 0) return CANCELLED;
      const answer = await host.ask(shots, signal);
      return signal.aborted ? CANCELLED : answer;
    } catch (error) {
      if (signal.aborted) return CANCELLED;
      host.warn(`Novogent could not show the screen: ${String(error)}`);
      return FAILED;
    } finally {
      try {
        back?.();
      } finally {
        this.stop = null;
      }
    }
  }
}
