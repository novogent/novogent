// Third-party code under the MIT license, changed for Novogent: see THIRD_PARTY_NOTICES.md, "Live voice engines".
/**
 * Talk-over detection shared by every voice engine's mic.
 *
 * Chromium's echo canceller (AEC3) mutes the near end for about the first second of double talk:
 * someone who talks over the voice loses their first words ("Actually, just the most important
 * thing" reached the server as "Most thing"), and anything listening to the cancelled capture hears
 * them that much later, so the reply also stops late. When none of the voice's audio reaches the mic
 * (headphones), there is nothing to cancel, so a second capture of the same mic runs with
 * cancellation off (noise suppression and gain control still on). `EchoRoute` decides which one to
 * trust, from the call itself.
 */

/** int16 RMS below this is not speech (the canceller's comfort noise sits near 3). */
const QUIET_RMS = 150;
/** Frames of the voice playing (cancelled track quiet) the verdict is read over: ~6 s. */
const EVIDENCE_WINDOW = 60;
/** No verdict before ~2 s of the voice has played. */
const MIN_EVIDENCE = 20;

/** A voice silenced for talk-over comes back if the engine has not confirmed a barge-in by then. */
export const TALK_OVER_CONFIRM_MS = 1_500;
/** A confirmed silence the engine never ends (it kept its reply going) lifts after this. */
const TALK_OVER_CONFIRMED_MAX_MS = 3_000;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);

  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/**
 * Which capture to trust. While the voice plays and the cancelled track hears no one, the
 * uncancelled track carries only the voice's echo: quiet there means no echo path, so the
 * uncancelled track is safe to use and keeps the start of a barge-in. The median shrugs off the
 * few frames where the canceller muted a user who started talking. The route only changes between
 * words, never inside an utterance.
 */
export class EchoRoute {
  private readonly evidence: number[] = [];
  private uncancelled = false;

  /** True: trust the uncancelled frame. */
  pick(cancelledRms: number, uncancelledRms: number, voicePlaying: boolean): boolean {
    if (voicePlaying && cancelledRms < QUIET_RMS) {
      this.evidence.push(uncancelledRms);

      if (this.evidence.length > EVIDENCE_WINDOW) {
        this.evidence.shift();
      }
    }

    const echoFree = this.evidence.length >= MIN_EVIDENCE && median(this.evidence) < QUIET_RMS;

    if (echoFree !== this.uncancelled && cancelledRms < QUIET_RMS && uncancelledRms < QUIET_RMS) {
      this.uncancelled = echoFree;
    }

    return this.uncancelled;
  }
}

/**
 * One talk-over silence: the voice goes quiet the moment the mic hears the user over it, and comes
 * back after TALK_OVER_CONFIRM_MS unless the engine confirms the barge-in (a cough, a door). A
 * confirmed silence holds until `release` (the engine cut its reply, or the reply ended), at most
 * TALK_OVER_CONFIRMED_MAX_MS.
 */
export class TalkOverHold {
  private readonly setSilenced: (silenced: boolean) => void;
  private timer: ReturnType<typeof setTimeout> | undefined = undefined;
  private held = false;

  constructor(setSilenced: (silenced: boolean) => void) {
    this.setSilenced = setSilenced;
  }

  get silenced(): boolean {
    return this.held;
  }

  /** The mic heard the user talking over the voice. */
  heard(): void {
    if (this.held) {
      return;
    }

    this.held = true;
    this.setSilenced(true);
    this.timer = setTimeout(() => this.release(), TALK_OVER_CONFIRM_MS);
  }

  /** The engine heard words: stay quiet until `release`, but never past TALK_OVER_CONFIRMED_MAX_MS
   *  (a backchannel, "mm-hmm", that the engine does not cut its reply for). */
  confirm(): void {
    if (!this.held) {
      return;
    }

    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.release(), TALK_OVER_CONFIRMED_MAX_MS);
  }

  release(): void {
    clearTimeout(this.timer);
    this.timer = undefined;

    if (this.held) {
      this.held = false;
      this.setSilenced(false);
    }
  }
}
