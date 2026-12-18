import {
  Downsampler,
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

const FRAME_MS = 20;
const FRAME_SAMPLES = (SPEECH_RATE * FRAME_MS) / 1000;

// Hands every block of microphone samples to the page; the turn-taking runs there.
const TAP = `
class NovogentTap extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor("novogent-tap", NovogentTap);
`;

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
  private node: AudioWorkletNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private down: Downsampler | null = null;
  private pending: number[] = [];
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
    if (!context || !("audioWorklet" in context)) throw new Error("No Web Audio");
    if (this.stream) return;
    const stream = await navigator.mediaDevices.getUserMedia({ audio: VOICE_CONSTRAINTS });
    if (this.closed) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    this.stream = stream;
    if (context.state === "suspended") await context.resume().catch(() => undefined);
    const url = URL.createObjectURL(new Blob([TAP], { type: "application/javascript" }));
    try {
      await context.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    if (this.closed) return;
    this.down = new Downsampler(context.sampleRate);
    this.source = context.createMediaStreamSource(stream);
    this.node = new AudioWorkletNode(context, "novogent-tap");
    this.node.port.onmessage = (message: MessageEvent<Float32Array>) => this.feed(message.data);
    // Not connected onward: nothing is played back.
    this.source.connect(this.node);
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
    if (this.node) this.node.port.onmessage = null;
    this.node?.disconnect();
    this.source?.disconnect();
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    void this.context?.close().catch(() => undefined);
    this.stream = null;
    this.node = null;
    this.source = null;
  }

  private feed(block: Float32Array): void {
    if (!this.down) return;
    for (const sample of this.down.push(block)) this.pending.push(sample);
    while (this.pending.length >= FRAME_SAMPLES) {
      const frame = Float32Array.from(this.pending.splice(0, FRAME_SAMPLES));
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
}
