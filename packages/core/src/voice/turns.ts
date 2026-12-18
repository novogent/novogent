/**
 * Turn-taking on a call, from the microphone's level alone. It learns the room's noise floor while
 * nobody talks and calls it speech when the level stays well above it. While the Bot speaks it
 * listens harder before calling it an interruption, so the Bot's own voice (mostly removed by echo
 * cancellation) does not cut the Bot off.
 */

/** What the microphone is for right now: your turn, talking over the Bot, or nothing. */
export type ListenMode = "listen" | "barge" | "off";

export interface TurnTakingOptions {
  /** Length of one frame, in milliseconds. */
  frameMs: number;
  /** A pause this long ends a turn. */
  endSilenceMs?: number;
  /** Speech shorter than this is a cough or a click, not a turn. */
  minSpeechMs?: number;
  /** Past this a turn is handed over anyway. */
  maxTurnMs?: number;
  /** Kept from before speech starts, so the first syllable is whole. */
  leadMs?: number;
  /** Meter level (0 to 1) that counts as talking over the Bot. */
  bargeLevel?: number;
  /** Talking over the Bot this long interrupts it. */
  bargeMs?: number;
}

export type TurnEvent<F> =
  | { type: "speech" }
  /** A finished turn: the frames from just before speech started to the end of the pause. */
  | { type: "turn"; frames: F[]; ms: number }
  /** What sounded like speech was not; nothing is coming. */
  | { type: "nothing" }
  /** The person started talking over the Bot. What they said so far starts the next turn. */
  | { type: "barge" };

export const TURN_DEFAULTS = {
  endSilenceMs: 800,
  minSpeechMs: 240,
  maxTurnMs: 60_000,
  leadMs: 300,
  bargeLevel: 0.3,
  bargeMs: 400,
} as const;

/** Speech sits around 0.02 to 0.2 RMS; this lifts it so a normal voice fills a meter. */
const METER_GAIN = 6;

/** A frame's loudness as a 0 to 1 meter level. */
export const meterLevel = (rms: number): number => Math.min(1, rms * METER_GAIN);

/** Root mean square of one frame of samples. */
export function rmsOf(frame: ArrayLike<number>): number {
  if (frame.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < frame.length; i++) {
    const value = frame[i] ?? 0;
    sum += value * value;
  }
  return Math.sqrt(sum / frame.length);
}

/** Cuts a microphone's frames into turns. `F` is the platform's frame (a `Float32Array` on the web). */
export class TurnTaker<F> {
  private modeNow: ListenMode = "off";
  private readonly frameMs: number;
  private readonly options: Required<Omit<TurnTakingOptions, "frameMs">>;
  private lead: F[] = [];
  private frames: F[] = [];
  private inSpeech = false;
  private speechMs = 0;
  private silenceMs = 0;
  private aboveMs = 0;
  private floor = 0.004;

  constructor(options: TurnTakingOptions) {
    this.frameMs = options.frameMs;
    this.options = { ...TURN_DEFAULTS, ...options };
  }

  get mode(): ListenMode {
    return this.modeNow;
  }

  /** The frames of the turn in progress, from just before speech started; empty between turns. */
  get turn(): readonly F[] {
    return this.inSpeech ? this.frames : [];
  }

  setMode(mode: ListenMode): void {
    if (mode === this.modeNow) return;
    this.modeNow = mode;
    this.reset();
  }

  /** Forgets a turn in progress (muted, or the mode changed). */
  reset(): void {
    this.frames = [];
    this.inSpeech = false;
    this.speechMs = 0;
    this.silenceMs = 0;
    this.aboveMs = 0;
  }

  /** Ends the turn now, whatever the level says (a tap on "done"). */
  finish(): TurnEvent<F> | null {
    if (!this.inSpeech) return null;
    const frames = this.frames;
    this.reset();
    return { type: "turn", frames, ms: frames.length * this.frameMs };
  }

  /** Judges one frame with its RMS loudness. */
  push(frame: F, rms: number): TurnEvent<F>[] {
    const { leadMs, endSilenceMs, minSpeechMs, maxTurnMs, bargeLevel, bargeMs } = this.options;
    this.lead.push(frame);
    if (this.lead.length > Math.ceil(leadMs / this.frameMs)) this.lead.shift();
    if (this.modeNow === "off") return [];

    const barge = this.modeNow === "barge";
    const threshold = barge
      ? Math.max(this.floor * 5, bargeLevel / METER_GAIN)
      : Math.max(this.floor * 3, 0.012);
    const loud = rms > threshold;
    // The room is learned only while it is quiet.
    if (!loud && !this.inSpeech) this.floor = this.floor * 0.97 + rms * 0.03;

    if (barge) {
      this.aboveMs = loud
        ? this.aboveMs + this.frameMs
        : Math.max(0, this.aboveMs - this.frameMs * 2);
      if (this.aboveMs < bargeMs) return [];
      this.modeNow = "listen";
      this.aboveMs = 0;
      this.inSpeech = true;
      this.frames = [...this.lead];
      this.speechMs = bargeMs;
      this.silenceMs = 0;
      return [{ type: "barge" }];
    }

    if (!this.inSpeech) {
      if (!loud) return [];
      this.inSpeech = true;
      this.frames = [...this.lead];
      this.speechMs = this.frameMs;
      this.silenceMs = 0;
      return [{ type: "speech" }];
    }

    this.frames.push(frame);
    if (loud) {
      this.speechMs += this.frameMs;
      this.silenceMs = 0;
    } else {
      this.silenceMs += this.frameMs;
    }
    const total = this.frames.length * this.frameMs;
    if (this.silenceMs < endSilenceMs && total < maxTurnMs) return [];
    const frames = this.frames;
    const spoke = this.speechMs;
    this.reset();
    return spoke >= minSpeechMs ? [{ type: "turn", frames, ms: total }] : [{ type: "nothing" }];
  }
}
