import {
  type AudioBuffer,
  type AudioContext,
  type AudioBufferSourceNode,
  decodeAudioData,
  getAudioDuration,
} from "react-native-audio-api";

import { openSound } from "./audio";

/** A voice needs no more, and the phone holds a playing note unpacked in its memory. */
const RATE = 24_000;
const LONG_RATE = 16_000;
const LONG_S = 5 * 60;
const MAX_S = 30 * 60;

/** The recording would take more memory than a phone gives the app. */
export class NoteTooLong extends Error {
  override name = "NoteTooLong";
}

/** Unpacks the recording at `uri`; the file is no longer needed then. */
export async function readNote(uri: string): Promise<AudioBuffer> {
  const seconds = await getAudioDuration(uri).catch(() => 0);
  if (seconds > MAX_S) throw new NoteTooLong("The recording is too long");
  return decodeAudioData(uri, seconds > LONG_S ? LONG_RATE : RATE);
}

/** Plays one unpacked recording from any place in it, at the speed the person picked. */
export class NotePlayback {
  private readonly buffer: AudioBuffer;
  private context: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  /** Where it stands in the recording, and since when on the context's clock. */
  private from = 0;
  private since = 0;
  private speed = 1;
  /** Hears that it stopped: paused, or played to its end. */
  onStop: (() => void) | null = null;

  constructor(buffer: AudioBuffer) {
    this.buffer = buffer;
  }

  get length(): number {
    return this.buffer.duration;
  }

  get at(): number {
    if (!this.context) return this.from;
    return Math.min(this.length, this.from + (this.context.currentTime - this.since) * this.speed);
  }

  /** Starts where it stands; false when the phone gives no sound. */
  play(speed: number): boolean {
    this.halt();
    const context = openSound({ aloud: true });
    if (!context) return false;
    const source = context.createBufferSource({ pitchCorrection: true });
    source.buffer = this.buffer;
    source.playbackRate.value = speed;
    source.connect(context.destination);
    source.onended = () => {
      if (this.source !== source) return;
      this.halt();
      this.from = 0;
      this.onStop?.();
    };
    this.context = context;
    this.source = source;
    this.speed = speed;
    this.since = context.currentTime;
    source.start(0, this.from);
    return true;
  }

  pause(): void {
    if (!this.source) return;
    this.halt();
    this.onStop?.();
  }

  private halt(): void {
    const { source, context } = this;
    if (!source || !context) return;
    this.from = this.at;
    this.source = null;
    this.context = null;
    source.onended = null;
    source.stop();
    void context.close().catch(() => undefined);
  }
}
