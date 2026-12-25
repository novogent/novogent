/** Quiet this long, and the Bot asks whether the person is still there. */
export const SILENCE_MS = 120_000;
/** Quiet this long after it asked, and the call ends. */
export const ANSWER_MS = 30_000;
/** The clock stands still while the Bot works, at most this long since somebody last spoke. */
export const WORK_MS = 600_000;

/** What is being said waits for its words this long, so nobody is asked or cut off mid-sentence. */
export const HEARING_MS = 60_000;

/** "Yes, I'm still here." is this long; in a language that writes less, more fits. */
const ANSWER_CHARS = 20;

/**
 * Whether words said after the question only answer it, so the Bot's work goes on untouched. Longer
 * ones may ask for something, and the Bot has to get them.
 */
export const onlyAnswers = (words: string): boolean => words.trim().length <= ANSWER_CHARS;

/**
 * How long nobody has spoken on a call, so one left on the table ends by itself instead of running
 * to the voice service's own limit. Only words count: music and noise are silence.
 */
export class SilenceClock {
  /** The Bot asked, and nobody has answered yet. */
  asked = false;
  private at = 0;
  private quiet = 0;
  private worked = 0;

  /** The person showed they are there, or the Bot told them something. */
  renew(now: number): void {
    this.asked = false;
    this.at = now;
    this.quiet = 0;
    this.worked = 0;
  }

  /** The time since the last look; what the call has to do now, if anything. */
  tick(
    now: number,
    { speaking, working, hearing }: { speaking: boolean; working: boolean; hearing: boolean },
  ): "ask" | "end" | null {
    const passed = Math.max(0, now - this.at);
    this.at = now;
    // The question itself is no sign that anybody listens.
    if (speaking && !this.asked) {
      this.renew(now);
      return null;
    }
    if (working && this.worked < WORK_MS) {
      this.worked += passed;
      return null;
    }
    this.quiet += passed;
    const wait = (this.asked ? ANSWER_MS : SILENCE_MS) + (hearing ? HEARING_MS : 0);
    if (this.quiet < wait) return null;
    if (this.asked) return "end";
    this.asked = true;
    this.quiet = 0;
    return "ask";
  }
}
