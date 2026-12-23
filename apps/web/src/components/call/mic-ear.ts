import {
  encodePcm,
  encodeWav,
  meterLevel,
  rmsOf,
  SPEECH_RATE,
  TurnTaker,
  type CallEar,
  type EarEvents,
  type ListenMode,
} from "@novogent/core";

import { newAudioContext, VOICE_CONSTRAINTS } from "@/components/voice/audio";
import { tapSpeech } from "@/components/voice/pcm-tap";

const FRAME_MS = 20;
const FRAME_SAMPLES = (SPEECH_RATE * FRAME_MS) / 1000;

/**
 * The microphone of a call: one stream for the whole call, read as raw samples in an AudioWorklet so
 * a turn is cut exactly where speech starts and stops. A turn's samples go out while it is said, to
 * be heard live, and once more as a small 16 kHz WAV when it ends. Nothing between turns leaves
 * the browser.
 */
export class MicEar implements CallEar {
  private readonly events: EarEvents;
  private readonly context: AudioContext | null;
  private stream: MediaStream | null = null;
  private untap: (() => void) | null = null;
  private readonly taker = new TurnTaker<Float32Array>({ frameMs: FRAME_MS });
  private muted = false;
  private closed = false;

  /** Make it inside the tap that starts the call. */
  constructor(events: EarEvents) {
    this.events = events;
    this.context = newAudioContext();
    void this.context?.resume().catch(() => undefined);
  }

  async open(): Promise<void> {
    const context = this.context;
    if (!context) throw new Error("No Web Audio");
    if (this.stream) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
    if (this.closed) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    this.stream = stream;
    if (context.state === "suspended") await context.resume().catch(() => undefined);
    const untap = await tapSpeech(context, stream, FRAME_SAMPLES, (frame) => this.feed(frame));
    if (this.closed) return untap();
    this.untap = untap;
    this.setMuted(this.muted);
  }

  setMode(mode: ListenMode): void {
    this.taker.setMode(mode);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    for (const track of this.stream?.getAudioTracks() ?? []) track.enabled = !muted;
    if (muted) this.taker.reset();
  }

  finish(): void {
    const event = this.taker.finish();
    if (event?.type === "turn") this.events.turn(encodeWav(event.frames));
  }

  close(): void {
    this.closed = true;
    this.taker.setMode("off");
    this.untap?.();
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    void this.context?.close().catch(() => undefined);
    this.stream = null;
    this.untap = null;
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
