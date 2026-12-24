import type { VoicePlatform } from "./platform.ts";
import { meterLevel, rmsOf, TurnTaker, type ListenMode } from "./turns.ts";
import type { CallEar, EarEvents } from "./use-call.ts";
import { encodePcm, encodeWav, SPEECH_RATE } from "./wav.ts";

const FRAME_MS = 20;
const FRAME_SAMPLES = (SPEECH_RATE * FRAME_MS) / 1000;

/**
 * The microphone of a call: open for the whole call and read as raw samples, so a turn is cut
 * exactly where speech starts and stops. A turn's samples go out while it is said, to be heard live,
 * and once more as a small 16 kHz WAV when it ends. Nothing between turns leaves the app.
 */
export class MicEar implements CallEar {
  private readonly events: EarEvents;
  private readonly mic: ReturnType<VoicePlatform["turnMicrophone"]>;
  private readonly taker = new TurnTaker<Float32Array>({ frameMs: FRAME_MS });
  private muted = false;
  private closed = false;

  /** Make it inside the tap that starts the call. */
  constructor(events: EarEvents, platform: VoicePlatform) {
    this.events = events;
    this.mic = platform.turnMicrophone();
  }

  async open(): Promise<void> {
    await this.mic.open(FRAME_SAMPLES, (frame) => this.feed(frame));
    if (!this.closed) this.setMuted(this.muted);
  }

  setMode(mode: ListenMode): void {
    this.taker.setMode(mode);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.mic.setMuted(muted);
    if (muted) this.taker.reset();
  }

  finish(): void {
    const event = this.taker.finish();
    if (event?.type === "turn") this.events.turn(encodeWav(event.frames));
  }

  close(): void {
    this.closed = true;
    this.taker.setMode("off");
    this.mic.close();
  }

  private feed(frame: Float32Array): void {
    if (this.closed) return;
    const rms = this.muted ? 0 : rmsOf(frame);
    this.events.level(meterLevel(rms));
    const events = this.taker.push(frame, rms);
    for (const event of events) {
      if (event.type === "speech" || event.type === "barge") {
        if (event.type === "speech") this.events.speech();
        else this.events.barge();
        // The turn so far, from just before the first syllable.
        this.events.audio(encodePcm([...this.taker.turn]));
      } else if (event.type === "nothing") this.events.nothing();
      else this.events.turn(encodeWav(event.frames));
    }
    if (events.length === 0 && this.taker.turn.length > 0) this.events.audio(encodePcm([frame]));
  }
}
