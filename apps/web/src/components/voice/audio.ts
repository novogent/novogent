import { micProblemOf, type CallProblem, type DictationProblem } from "@novogent/core";

/** Browsers lend the microphone only to secure pages (https, or this computer). */
export const micAvailable = (): boolean =>
  typeof window !== "undefined" &&
  window.isSecureContext &&
  typeof navigator.mediaDevices?.getUserMedia === "function";

/** A refused or failed microphone in the person's terms. */
export function micProblem(error: unknown): CallProblem & DictationProblem {
  const name = error instanceof DOMException ? error.name : null;
  return micProblemOf(name, micAvailable());
}

/** What a call and dictation ask the microphone for: one voice, cleaned of the room and the speaker. */
export const VOICE_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  channelCount: 1,
};

/**
 * A level meter on a voice: 0 to 1, read as often as a call's rings draw. Unless `listenOnly`,
 * sound passes through `node` on its way to the context's output.
 */
export class Meter {
  readonly node: AnalyserNode;
  private readonly samples = new Float32Array(512);

  constructor(context: BaseAudioContext, listenOnly = false) {
    this.node = context.createAnalyser();
    this.node.fftSize = this.samples.length;
    if (!listenOnly) this.node.connect(context.destination);
  }

  level(): number {
    this.node.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const sample of this.samples) sum += sample * sample;
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 4);
  }
}

/** A Web Audio context, or null where the browser has none. */
export function newAudioContext(): AudioContext | null {
  try {
    return new AudioContext();
  } catch {
    return null;
  }
}
